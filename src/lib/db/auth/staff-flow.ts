/**
 * دخول الموظفين (برومت v3.0 §3 «الدخول» و§5.9): اسم مستخدم يقابله البريد الاصطناعي (القرار 315)،
 * وكلمة مرور، وقفل مؤقت بعد 5 محاولات خاطئة لمدة 15 دقيقة (staff_login_status وstaff_login_failed)،
 * وتسجيل الجهاز (staff_login_succeeded)، وأول دخول يفرض تغيير كلمة المرور، وتطبيق التحقق إلزامي للقائد
 * ولمن فُرض عليه (TOTP، والجلسة aal2).
 *
 * منطق واحد للمشغّلين فوق StaffAuthBackend (Supabase Auth، أو جدولا الدخول المحليان)، فيُختبر بالقاعدة
 * المحلية مباشرة.
 */
import { toString as qrToString } from "qrcode";
import { allowStaffLogin, type RateLimiter } from "@/lib/rate-limit";
import { toDbError } from "../errors";
import type { Actor, Executor } from "../exec/types";
import type { StaffRow } from "../types";
import { staffGate, type AuthenticatedActor, type SessionTimes, type StaffGate } from "./access";
import { staffEmail } from "./constants";
import { STAFF_MESSAGES, lockedMessage } from "./messages";
import type { MfaEnrollResult } from "./types";

export interface TotpFactor {
  id: string;
  status: "verified" | "unverified";
}

export type UpdatePasswordOutcome = { ok: true } | { ok: false; reason: "same" | "weak" | "error" };

/** ما يختلف بين المشغّلين في دخول الموظفين */
export interface StaffAuthBackend {
  /** يتحقق من كلمة المرور ويفتح الجلسة (aal1). null = خطأ */
  signInWithPassword(email: string, password: string): Promise<{ actor: AuthenticatedActor; times: SessionTimes } | null>;
  updatePassword(actor: AuthenticatedActor, password: string): Promise<UpdatePasswordOutcome>;
  signOut(): Promise<void>;
  executorFor(actor: Actor): Promise<Executor>;
  /**
   * منفّذ الخادم (المفتاح السري): لدوال القفل وتسجيل المحاولة الخاطئة وعلامة تغيير كلمة المرور. هذه الدوال
   * لا ينفّذها الزائر ولا الموظف بجلسته (ترحيل التشديد الأمني): كان أي زائر يقفل حساباً باسمه.
   */
  serviceExecutor(): Promise<Executor>;
  totpFactors(actor: AuthenticatedActor): Promise<TotpFactor[]>;
  /** عامل TOTP جديد غير مؤكد (ويحذف غير المؤكد القديم): رابط otpauth وسره */
  enrollTotp(actor: AuthenticatedActor, label: string): Promise<{ factorId: string; uri: string; secret: string }>;
  /** يتحقق من الكود ويرفع الجلسة إلى aal2. null = الكود خطأ */
  verifyTotp(actor: AuthenticatedActor, factorId: string, code: string): Promise<AuthenticatedActor | null>;
}

export type StaffSignInResult =
  | { ok: true; staff: StaffRow; gate: Exclude<StaffGate, "inactive" | "revoked"> }
  | { ok: false; code: "invalid" | "locked" | "inactive" | "limited" | "failed"; error: string };

function lockedUntilOf(value: { locked_until: string | null } | null | undefined, now: Date): string | null {
  const until = value?.locked_until ?? null;
  return until && Date.parse(until) > now.getTime() ? until : null;
}

export async function signInStaff(
  backend: StaffAuthBackend,
  limiter: RateLimiter,
  input: { username: string; password: string; ip: string | null; userAgent: string | null },
  now: Date = new Date(),
): Promise<StaffSignInResult> {
  const invalid = { ok: false, code: "invalid", error: STAFF_MESSAGES.invalid } as const;
  if (!(await allowStaffLogin(limiter, input.ip))) return { ok: false, code: "limited", error: STAFF_MESSAGES.limited };

  let service: Executor;
  try {
    service = await backend.serviceExecutor();
    // المقفول لا تُجرَّب كلمة مروره أصلاً
    const status = await service.rpc("staff_login_status", { p_username: input.username });
    const locked = lockedUntilOf(status, now);
    if (locked) return { ok: false, code: "locked", error: lockedMessage(locked, now) };
  } catch (error) {
    console.error("[auth] تعذّر فحص قفل الحساب", toDbError(error).code);
    return { ok: false, code: "failed", error: STAFF_MESSAGES.failed };
  }

  const signedIn = await backend.signInWithPassword(staffEmail(input.username), input.password);
  if (!signedIn) {
    try {
      const failed = await service.rpc("staff_login_failed", { p_username: input.username, p_user_agent: input.userAgent, p_ip: input.ip });
      const locked = lockedUntilOf(failed, now);
      if (locked) return { ok: false, code: "locked", error: lockedMessage(locked, now) };
    } catch (error) {
      if (toDbError(error).dbMessage === "rate_limited") return { ok: false, code: "limited", error: STAFF_MESSAGES.limited };
      console.error("[auth] تعذّر تسجيل المحاولة الخاطئة", toDbError(error).code);
    }
    return invalid;
  }

  const db = await backend.executorFor(signedIn.actor);
  let staff: StaffRow;
  try {
    staff = await db.rpc("staff_login_succeeded", { p_user_agent: input.userAgent, p_ip: input.ip });
  } catch (error) {
    // مقفول أو معطّل أو ليس موظفاً (حساب عميل): لا جلسة
    await backend.signOut();
    const e = toDbError(error);
    if (e.dbMessage === "account_locked") return { ok: false, code: "locked", error: lockedMessage(e.details, now) };
    if (e.dbMessage === "account_inactive") return { ok: false, code: "inactive", error: STAFF_MESSAGES.inactive };
    return invalid;
  }

  const gate = staffGate(staff, signedIn.times);
  if (gate === "inactive" || gate === "revoked") {
    await backend.signOut();
    return gate === "inactive" ? { ok: false, code: "inactive", error: STAFF_MESSAGES.inactive } : invalid;
  }
  return { ok: true, staff, gate };
}

/** أول دخول (أو بعد إعادة التعيين): كلمة مرور جديدة، ثم يرفع الخادم العلامة (staff_password_changed) */
export async function changeStaffPassword(
  backend: StaffAuthBackend,
  actor: AuthenticatedActor,
  username: string,
  password: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (password.toLowerCase().includes(username.toLowerCase())) return { ok: false, error: STAFF_MESSAGES.sameAsUsername };
  const updated = await backend.updatePassword(actor, password);
  if (!updated.ok) {
    if (updated.reason === "same") return { ok: false, error: "اختر كلمة مرور جديدة غير الحالية." };
    if (updated.reason === "weak") return { ok: false, error: STAFF_MESSAGES.newPassword };
    return { ok: false, error: STAFF_MESSAGES.passwordFailed };
  }
  try {
    const service = await backend.serviceExecutor();
    await service.rpc("staff_password_changed", { p_staff: actor.sub });
  } catch (error) {
    console.error("[auth] تعذّر تسجيل تغيير كلمة المرور", toDbError(error).code);
    return { ok: false, error: STAFF_MESSAGES.passwordFailed };
  }
  return { ok: true };
}

/** هل يسجّل الموظف تطبيق التحقق لأول مرة، أم عنده عامل مؤكد يُتحدى به */
export async function mfaMode(backend: StaffAuthBackend, actor: AuthenticatedActor): Promise<{ mode: "enroll" } | { mode: "challenge"; factorId: string }> {
  const factors = await backend.totpFactors(actor);
  const verified = factors.find((f) => f.status === "verified");
  return verified ? { mode: "challenge", factorId: verified.id } : { mode: "enroll" };
}

/** رمز QR بصيغة SVG من رابط otpauth (مكتبة qrcode)، رابط بيانات لعنصر img */
export async function qrDataUrl(uri: string): Promise<string> {
  const svg = await qrToString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function startTotpEnrollment(backend: StaffAuthBackend, actor: AuthenticatedActor, label: string): Promise<MfaEnrollResult> {
  try {
    const state = await mfaMode(backend, actor);
    // عنده تطبيق مؤكد: التسجيل الجديد يحتاج القائد (حذف العامل من اللوحة)، والدخول بالتحدي
    if (state.mode === "challenge") return { ok: false, error: "تطبيق التحقق مفعّل لحسابك. اكتب الكود منه." };
    const enrolled = await backend.enrollTotp(actor, label);
    return { ok: true, factorId: enrolled.factorId, secret: enrolled.secret, uri: enrolled.uri, qr: await qrDataUrl(enrolled.uri) };
  } catch (error) {
    console.error("[auth] تعذّر بدء تسجيل تطبيق التحقق", error instanceof Error ? error.message : error);
    return { ok: false, error: STAFF_MESSAGES.mfaFailed };
  }
}

/** التحدي (العامل المؤكد) أو تأكيد التسجيل (factorId الجديد): الجلسة بعده aal2 */
export async function verifyTotp(
  backend: StaffAuthBackend,
  actor: AuthenticatedActor,
  input: { factorId?: string; code: string },
): Promise<{ ok: true; actor: AuthenticatedActor } | { ok: false; error: string }> {
  let factorId = input.factorId;
  if (!factorId) {
    const state = await mfaMode(backend, actor);
    if (state.mode !== "challenge") return { ok: false, error: STAFF_MESSAGES.mfaFailed };
    factorId = state.factorId;
  } else {
    const factors = await backend.totpFactors(actor);
    if (!factors.some((f) => f.id === factorId)) return { ok: false, error: STAFF_MESSAGES.mfaFailed };
  }
  const upgraded = await backend.verifyTotp(actor, factorId, input.code);
  return upgraded ? { ok: true, actor: upgraded } : { ok: false, error: STAFF_MESSAGES.totp };
}
