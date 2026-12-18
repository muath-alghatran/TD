/**
 * حالة جلسة الموظف ومطالبات JWT — دوال صافية بلا قاعدة ولا next، فوق قواعد src/lib/domain/permissions.ts
 * (نفس has_permission في القاعدة: الحساب نشط، والجلسة بعد sessions_revoked_at، والقائد ومن فُرض عليه
 * تطبيق التحقق بمستوى aal2). session.ts يقرأ الصفوف ويمررها هنا.
 */
import { isSessionValid, permissionsOf, type PermissionKey, type StaffPrincipal } from "@/lib/domain/permissions";
import type { Aal, Actor } from "../exec/types";
import type { StaffRow } from "../types";

/** ما ينقص جلسة الموظف قبل اللوحة، بالترتيب: معطّل، أُخرج من كل الأجهزة، تطبيق التحقق، كلمة المرور */
export type StaffGate = "ok" | "inactive" | "revoked" | "mfa" | "password";

export type AuthenticatedActor = Extract<Actor, { role: "authenticated" }>;

/** وقت بدء الجلسة بالثواني لمقارنته بـ sessions_revoked_at */
export interface SessionTimes {
  aal: Aal;
  /** وقت إصدار الرمز الحالي (iat) */
  iat: number | null;
  /**
   * وقت الدخول نفسه: أقدم طريقة في amr (كلمة المرور أو الكود). رمز Supabase يتجدد كل ساعة بـ iat
   * جديد، فـ iat وحده يجعل جلسة صدرت قبل «أخرجه من كل الأجهزة» تمر بعد أول تجديد إن بقي رمز التجديد.
   */
  authTime: number | null;
}

type StaffFields = Pick<StaffRow, "role" | "active" | "mfa_required" | "sessions_revoked_at" | "must_change_password">;

function principal(staff: StaffFields, permissions: readonly string[] = []): StaffPrincipal {
  return {
    role: staff.role,
    active: staff.active,
    mfa_required: staff.mfa_required,
    sessions_revoked_at: staff.sessions_revoked_at,
    permissions,
  };
}

/** وقت المقارنة: وقت الدخول إن عُرف (الأقدم والأشد)، وإلا iat */
export function sessionStart(times: SessionTimes): number | null {
  return times.authTime ?? times.iat;
}

function domainSession(times: SessionTimes) {
  const start = sessionStart(times);
  return { aal: times.aal, issued_at: start === null ? null : start * 1000 };
}

/** تطبيق التحقق إلزامي للقائد دائماً، ولمن فرضه القائد عليه */
export function mfaRequired(staff: Pick<StaffRow, "role" | "mfa_required">): boolean {
  return staff.role === "leader" || staff.mfa_required;
}

/** ما ينقص الجلسة: معطّل ← أُخرج ← تطبيق التحقق ← تغيير كلمة المرور ← جاهزة */
export function staffGate(staff: StaffFields, times: SessionTimes): StaffGate {
  if (!staff.active) return "inactive";
  const session = domainSession(times);
  // الإخراج وحده: نفس القاعدة بلا شرط التحقق
  if (!isSessionValid({ ...principal(staff), role: "supervisor", mfa_required: false }, session)) return "revoked";
  if (!isSessionValid(principal(staff), session)) return "mfa";
  if (staff.must_change_password) return "password";
  return "ok";
}

/** صلاحيات الموظف الفعلية في هذه الجلسة (القائد كلها بـ aal2، والمشرف ما مُنح له من القابلة للمنح) */
export function effectivePermissions(staff: StaffFields, granted: readonly string[], times: SessionTimes): PermissionKey[] {
  return permissionsOf(principal(staff, granted), domainSession(times));
}

/** مطالبات JWT كما ترجعها supabase.auth.getClaims() */
export interface JwtClaims {
  sub?: string;
  role?: string;
  aal?: string;
  iat?: number;
  exp?: number;
  session_id?: string;
  phone?: string;
  email?: string;
  amr?: { method?: string; timestamp?: number }[] | null;
  is_anonymous?: boolean;
}

/** أقدم وقت في amr (وقت الدخول نفسه)، أو null */
export function authTimeFromAmr(amr: JwtClaims["amr"]): number | null {
  if (!Array.isArray(amr)) return null;
  const times = amr.map((m) => m?.timestamp).filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t > 0);
  return times.length ? Math.min(...times) : null;
}

/** المطالبات ← Actor المنفّذ، وأوقات الجلسة. المجهول أو بلا sub ← زائر */
export function actorFromClaims(claims: JwtClaims | null | undefined): { actor: Actor; times: SessionTimes | null } {
  if (!claims || typeof claims.sub !== "string" || !claims.sub || claims.role !== "authenticated" || claims.is_anonymous) {
    return { actor: { role: "anon" }, times: null };
  }
  const aal: Aal = claims.aal === "aal2" ? "aal2" : "aal1";
  const iat = typeof claims.iat === "number" ? claims.iat : null;
  const actor: AuthenticatedActor = {
    role: "authenticated",
    sub: claims.sub,
    aal,
    ...(iat !== null ? { iat } : {}),
    ...(claims.phone ? { phone: claims.phone } : {}),
    ...(claims.email ? { email: claims.email } : {}),
    ...(claims.session_id ? { session_id: claims.session_id } : {}),
  };
  return { actor, times: { aal, iat, authTime: authTimeFromAmr(claims.amr) } };
}

/**
 * حمولة رمز الدخول بلا تحقق من التوقيع — للرمز الذي أعاده Supabase للتو في نفس الطلب (بعد الدخول أو
 * تطبيق التحقق). الجلسات المخزنة تُقرأ بـ getClaims الذي يتحقق من التوقيع.
 */
export function decodeJwtPayload(token: string | null | undefined): JwtClaims | null {
  if (!token) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof atob === "function" ? new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))) : "";
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as JwtClaims) : null;
  } catch {
    return null;
  }
}

/** أوقات الجلسة من Actor وحده (الجلسة المحلية: iat هو وقت الدخول) */
export function timesFromActor(actor: AuthenticatedActor): SessionTimes {
  return { aal: actor.aal ?? "aal1", iat: actor.iat ?? null, authTime: null };
}
