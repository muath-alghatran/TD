import "server-only";
/**
 * جلسة الطلب الحالي (خطة v3.0 §8): من يدخل، وبأي مستوى تحقق، وما ينقصه قبل اللوحة.
 *
 * - getSession(): { kind: 'anon' | 'customer' | 'staff', actor, aal, customer?, staff? } — مرة واحدة لكل
 *   طلب (React cache). الحساب بلا صف في staff أو customers زائر (لا يصل لشيء)، والموظف المعطّل أو الذي
 *   أُخرج من كل الأجهزة زائر بسبب (ended).
 * - requireCustomer() وrequireStaff(perm?) وrequireLeader(): للصفحات (تعيد توجيهاً) ولـ Server Actions
 *   ({ onFail: 'throw' } فترمي DbError). الحماية الأخيرة دائماً في القاعدة (RLS وhas_permission).
 *
 * التوجيه: الموظف بلا جلسة ← /admin/login، وبلا تطبيق التحقق ← /admin/mfa، وبكلمة مرور مؤقتة ←
 * /admin/password، وبلا الصلاحية ← 404 (القسم الذي ليس له لا يظهر له). العميل بلا جلسة ← /login.
 */
import { headers } from "next/headers";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import type { PermissionKey } from "@/lib/domain/permissions";
import { dbDriver } from "./driver";
import { sessionExecutor } from "./exec";
import { DbError, eq, type Actor, type Executor } from "./exec/types";
import { readLocalActor } from "./local/session-cookie";
import { serverClient } from "./supabase/clients";
import type { CustomersRow } from "./types";
import { actorFromClaims, timesFromActor, type JwtClaims, type SessionTimes } from "./auth/access";
import { CUSTOMER_LOGIN_PATH, PATH_HEADER, STAFF_LOGIN_PATH, STAFF_MFA_PATH, STAFF_PASSWORD_PATH } from "./auth/constants";
import { toAdminPath } from "./auth/routes";
import { anonSession, buildSession, type AppSession, type CustomerSession, type SessionRows, type StaffAppSession, type StaffSession } from "./auth/session-model";

export { can } from "./auth/session-model";
export type { AppSession, CustomerSession, StaffAppSession, StaffSession } from "./auth/session-model";

interface CurrentActor {
  actor: Actor;
  times: SessionTimes | null;
}

/** من الكوكي: Supabase (getClaims يتحقق من التوقيع ويجدّد الرمز إن انتهى) أو الجلسة المحلية الموقّعة */
export const currentActor = cache(async (): Promise<CurrentActor> => {
  try {
    if (dbDriver() === "supabase") {
      const supabase = await serverClient();
      const { data, error } = await supabase.auth.getClaims();
      if (error || !data) return { actor: { role: "anon" }, times: null };
      return actorFromClaims(data.claims as JwtClaims);
    }
    const actor = await readLocalActor();
    return actor.role === "authenticated" ? { actor, times: timesFromActor(actor) } : { actor, times: null };
  } catch (error) {
    // أخطاء Next الداخلية (قراءة الكوكيز وقت البناء تعلن الصفحة ديناميكية) تمر كما هي، لا تُسجَّل عطلاً
    unstable_rethrow(error);
    console.error("[session] تعذّرت قراءة الجلسة", error instanceof Error ? error.message : error);
    return { actor: { role: "anon" }, times: null };
  }
});

/** صفوف الجلسة بجلسة صاحبها نفسه (RLS: كل حساب يقرأ صفه وصلاحياته) */
export async function loadSessionRows(db: Executor, sub: string): Promise<SessionRows> {
  const staff = await db.selectOne("staff", { filters: [eq("id", sub)] });
  if (staff) {
    const granted =
      staff.role === "supervisor"
        ? (await db.select("staff_permissions", { columns: ["permission_key"], filters: [eq("staff_id", sub)] })).map((r) => r.permission_key)
        : [];
    return { staff, granted, customer: null };
  }
  const customer = await db.selectOne("customers", { filters: [eq("id", sub)] });
  return { staff: null, granted: [], customer };
}

export const getSession = cache(async (): Promise<AppSession> => {
  const { actor, times } = await currentActor();
  if (actor.role !== "authenticated") return anonSession(actor);
  try {
    const db = await sessionExecutor();
    return buildSession(actor, times, await loadSessionRows(db, actor.sub));
  } catch (error) {
    unstable_rethrow(error);
    console.error("[session] تعذّرت قراءة صف الحساب", error instanceof Error ? error.message : error);
    return anonSession(actor);
  }
});

type OnFail = "redirect" | "throw";

export interface RequireOptions {
  /** redirect (الافتراضي، للصفحات) أو throw (لـ Server Actions: DbError) */
  onFail?: OnFail;
  /** مسار الرجوع بعد الدخول — الافتراضي المسار الحالي كما مرره proxy */
  next?: string;
}

/** المسار الحالي كما مرره proxy (ترويسة x-td-path)، أو null */
async function currentPath(): Promise<string | null> {
  try {
    const value = (await headers()).get(PATH_HEADER);
    return value && value.startsWith("/") && !value.startsWith("//") ? value : null;
  } catch {
    return null;
  }
}

function withQuery(path: string, params: Record<string, string | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export interface CustomerContext {
  session: CustomerSession;
  customer: CustomersRow;
  /** المنفّذ بجلسة العميل */
  db: Executor;
}

export async function requireCustomer(options: RequireOptions = {}): Promise<CustomerContext> {
  const session = await getSession();
  if (session.kind === "customer") return { session, customer: session.customer, db: await sessionExecutor() };
  if (options.onFail === "throw") throw new DbError("not_authenticated", "PT401");
  redirect(withQuery(CUSTOMER_LOGIN_PATH, { next: options.next ?? (await currentPath()) }));
}

export interface StaffContext {
  session: StaffAppSession;
  staff: StaffSession;
  /** المنفّذ بجلسة الموظف */
  db: Executor;
}

/**
 * موظف بجلسة جاهزة (تطبيق التحقق وكلمة المرور)، وبالصلاحية إن طُلبت. بلا دخول ← صفحة الدخول بمسار
 * الرجوع، وبلا تطبيق التحقق ← /admin/mfa، وبكلمة مرور مؤقتة ← /admin/password، وبلا الصلاحية ← 404.
 */
export async function requireStaff(permission?: PermissionKey, options: RequireOptions = {}): Promise<StaffContext> {
  const session = await getSession();
  const mode: OnFail = options.onFail ?? "redirect";
  const next = options.next ?? toAdminPath((await currentPath()) ?? "/admin");

  if (session.kind !== "staff") {
    if (mode === "throw") throw new DbError("not_authenticated", "PT401");
    redirect(withQuery(STAFF_LOGIN_PATH, { next, reason: session.kind === "anon" ? session.ended : null }));
  }
  if (session.staff.gate === "mfa") {
    if (mode === "throw") throw new DbError("forbidden", "42501", "mfa_required");
    redirect(withQuery(STAFF_MFA_PATH, { next }));
  }
  if (session.staff.gate === "password") {
    if (mode === "throw") throw new DbError("forbidden", "42501", "password_change_required");
    redirect(withQuery(STAFF_PASSWORD_PATH, { next }));
  }
  if (permission && !session.staff.permissions.includes(permission)) {
    if (mode === "throw") throw new DbError("forbidden", "42501", permission);
    notFound();
  }
  return { session, staff: session.staff, db: await sessionExecutor() };
}

/** القائد بجلسة aal2 (تطبيق التحقق إلزامي له، فجلسته الجاهزة aal2 دائماً) */
export async function requireLeader(options: RequireOptions = {}): Promise<StaffContext> {
  const context = await requireStaff(undefined, options);
  if (context.staff.role !== "leader" || context.session.aal !== "aal2") {
    if (options.onFail === "throw") throw new DbError("leader_only", "42501");
    notFound();
  }
  return context;
}
