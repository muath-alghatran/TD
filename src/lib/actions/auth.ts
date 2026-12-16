"use server";
/**
 * Server Actions الدخول (خطة v3.0 §8): تحقق zod أولاً، ثم حد المحاولات والجلسة، ثم المنطق المشترك
 * (src/lib/db/auth/*-flow.ts) فوق خلفية المشغّل. الأخطاء رسائل عربية قصيرة تعرضها النماذج كما هي.
 *
 * العميل: loginHint وsendCustomerCode وverifyCustomerCode وgetCustomerSession وsignOutCustomer
 * وsyncGuestGarage. الموظفون (نماذج useActionState): staffSignIn وchangeStaffPassword
 * وstartMfaEnrollment وverifyStaffMfa وstaffSignOut، وrevokeStaffSessions للقائد.
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp, dbRateLimiter, type RateLimiter } from "@/lib/rate-limit";
import {
  changePasswordSchema,
  firstIssue,
  parseGarage,
  sendCodeSchema,
  staffIdSchema,
  staffSignInSchema,
  verifyCodeSchema,
  verifyMfaSchema,
} from "@/lib/validation/auth";
import { phoneAuthBackend, staffAuthBackend } from "@/lib/db/auth/backend";
import { AUTH_HINT_COOKIE, STAFF_LOGIN_PATH, STAFF_MFA_PATH, STAFF_PASSWORD_PATH } from "@/lib/db/auth/constants";
import { sendCustomerCode as sendCodeFlow, toClientCustomer, verifyCustomerCode as verifyCodeFlow } from "@/lib/db/auth/customer-flow";
import { uploadGuestGarage } from "@/lib/db/auth/garage";
import { STAFF_MESSAGES } from "@/lib/db/auth/messages";
import { changeStaffPassword as changePasswordFlow, signInStaff, startTotpEnrollment, verifyTotp } from "@/lib/db/auth/staff-flow";
import type { ClientCustomer, LoginHint, MfaEnrollResult, SendCodeResult, StaffFormState, VerifyCodeResult } from "@/lib/db/auth/types";
import { dbDriver, onVercel } from "@/lib/db/driver";
import { dbErrorText } from "@/lib/db/errors";
import { sessionExecutor } from "@/lib/db/exec";
import { getSession, requireStaff } from "@/lib/db/session";

/* ───────────── مساعدات ───────────── */

/** حد المحاولات بجلسة الطلب الحالي. بلا منفّذ لا عدّ ممكن، فيُرفض (لا عدّ = لا مرور) */
async function rateLimiter(): Promise<RateLimiter> {
  try {
    return dbRateLimiter(await sessionExecutor());
  } catch {
    return { allow: async () => false };
  }
}

async function requestMeta() {
  const h = await headers();
  return { ip: clientIp(h), userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

/** علامة «داخل» للمتصفح (بلا بيانات) — تُكتب أو تُحذف فقط حين تتغير، فلا تُعاد الصفحة بلا داعٍ */
async function syncHint(signedIn: boolean): Promise<void> {
  const store = await cookies();
  const has = store.get(AUTH_HINT_COOKIE)?.value === "1";
  if (signedIn && !has) {
    store.set(AUTH_HINT_COOKIE, "1", {
      path: "/",
      sameSite: "lax",
      secure: onVercel(),
      httpOnly: false,
      maxAge: 400 * 24 * 60 * 60,
    });
  } else if (!signedIn && store.has(AUTH_HINT_COOKIE)) {
    store.delete(AUTH_HINT_COOKIE);
  }
}

/* ───────────── العميل ───────────── */

/** تلميح أرقام الاختبار — في المشغّل المحلي وحده، وإلا null */
export async function loginHint(): Promise<LoginHint | null> {
  if (dbDriver() !== "local") return null;
  const { LOCAL_TEST_CODE, LOCAL_TEST_PHONES } = await import("@/lib/db/local/fixtures");
  return { firstPhone: LOCAL_TEST_PHONES[0], lastPhone: LOCAL_TEST_PHONES[LOCAL_TEST_PHONES.length - 1], code: LOCAL_TEST_CODE };
}

export async function sendCustomerCode(input: { name: string; phone: string }): Promise<SendCodeResult> {
  const parsed = sendCodeSchema.safeParse(input);
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return { ok: false, error: issue.message, field: issue.field === "name" ? "name" : "phone" };
  }
  const { ip } = await requestMeta();
  return sendCodeFlow(await phoneAuthBackend(), await rateLimiter(), { phone: parsed.data.phone }, ip);
}

export async function verifyCustomerCode(input: { name: string; phone: string; code: string; garage?: unknown[] }): Promise<VerifyCodeResult> {
  const parsed = verifyCodeSchema.safeParse(input);
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    const field = issue.field === "name" || issue.field === "phone" ? issue.field : "code";
    return { ok: false, error: issue.message, field, wrong: field === "code" };
  }
  const { ip } = await requestMeta();
  const result = await verifyCodeFlow(await phoneAuthBackend(), await rateLimiter(), parsed.data, ip);
  if (result.ok) await syncHint(true);
  return result;
}

/** العميل الداخل للمتصفح (requireLogin وقائمة الحساب)، أو null — ويحدّث علامة «داخل» */
export async function getCustomerSession(): Promise<ClientCustomer | null> {
  const session = await getSession();
  const customer = session.kind === "customer" ? toClientCustomer(session.customer) : null;
  await syncHint(customer !== null);
  return customer;
}

export async function signOutCustomer(): Promise<void> {
  try {
    await (await phoneAuthBackend()).signOut();
  } finally {
    await syncHint(false);
  }
}

/** يرفع سيارات «كراجي» من الجهاز لحساب العميل الداخل (بنفس المعرّفات، إدراج فقط) */
export async function syncGuestGarage(garage: unknown[]): Promise<{ ok: boolean; uploaded: number }> {
  const session = await getSession();
  if (session.kind !== "customer") return { ok: false, uploaded: 0 };
  const uploaded = await uploadGuestGarage(await sessionExecutor(), session.customer.id, parseGarage(garage));
  return { ok: true, uploaded };
}

/* ───────────── الموظفون ───────────── */

function nextStep(gate: "ok" | "mfa" | "password", next: string): string {
  if (gate === "mfa") return `${STAFF_MFA_PATH}?next=${encodeURIComponent(next)}`;
  if (gate === "password") return `${STAFF_PASSWORD_PATH}?next=${encodeURIComponent(next)}`;
  return next;
}

/** نموذج /admin/login: اسم المستخدم وكلمة المرور، ثم تطبيق التحقق أو تغيير كلمة المرور أو اللوحة */
export async function staffSignIn(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const parsed = staffSignInSchema.safeParse({
    username: formData.get("username") ?? "",
    password: formData.get("password") ?? "",
    next: formData.get("next"),
  });
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return { error: issue.message, field: issue.field };
  }
  const { ip, userAgent } = await requestMeta();
  const { username, password, next } = parsed.data;
  const result = await signInStaff(await staffAuthBackend(), await rateLimiter(), { username, password, ip, userAgent });
  if (!result.ok) return { error: result.error, field: result.code === "invalid" ? "password" : null };
  redirect(nextStep(result.gate, next));
}

/** نموذج /admin/password: أول دخول (أو بعد إعادة التعيين) */
export async function changeStaffPassword(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const session = await getSession();
  if (session.kind !== "staff") redirect(STAFF_LOGIN_PATH);
  if (session.staff.gate === "mfa") redirect(STAFF_MFA_PATH);
  // أول دخول أو بعد إعادة التعيين فقط: تغيير كلمة المرور بلا الحالية لا يُفتح لكل جلسة
  if (!session.staff.must_change_password) return { error: STAFF_MESSAGES.passwordFailed, field: null };
  const parsed = changePasswordSchema.safeParse({
    password: formData.get("password") ?? "",
    confirm: formData.get("confirm") ?? "",
    next: formData.get("next"),
  });
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return { error: issue.message, field: issue.field };
  }
  const result = await changePasswordFlow(await staffAuthBackend(), session.actor, session.staff.username, parsed.data.password);
  if (!result.ok) return { error: result.error, field: "password" };
  redirect(parsed.data.next);
}

/** يبدأ تسجيل تطبيق التحقق: رمز QR من رابط otpauth وسر يُكتب يدوياً */
export async function startMfaEnrollment(): Promise<MfaEnrollResult> {
  const session = await getSession();
  if (session.kind !== "staff") return { ok: false, error: STAFF_MESSAGES.revoked };
  // للمفروض عليه تطبيق التحقق وجلسته aal1 فقط
  if (session.staff.gate !== "mfa") return { ok: false, error: STAFF_MESSAGES.mfaFailed };
  return startTotpEnrollment(await staffAuthBackend(), session.actor, session.staff.username);
}

/** نموذج /admin/mfa: كود التطبيق (تحدٍّ أو تأكيد تسجيل)، والجلسة بعده aal2 */
export async function verifyStaffMfa(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const session = await getSession();
  if (session.kind !== "staff") redirect(STAFF_LOGIN_PATH);
  if (session.staff.gate !== "mfa") redirect(session.staff.gate === "password" ? STAFF_PASSWORD_PATH : "/admin");
  const parsed = verifyMfaSchema.safeParse({
    factorId: formData.get("factorId") ?? "",
    code: formData.get("code") ?? "",
    next: formData.get("next"),
  });
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return { error: issue.message, field: issue.field };
  }
  const result = await verifyTotp(await staffAuthBackend(), session.actor, { factorId: parsed.data.factorId, code: parsed.data.code });
  if (!result.ok) return { error: result.error, field: "code" };
  redirect(session.staff.must_change_password ? nextStep("password", parsed.data.next) : parsed.data.next);
}

export async function staffSignOut(): Promise<void> {
  await (await staffAuthBackend()).signOut();
  redirect(STAFF_LOGIN_PATH);
}

/** «أخرجه من كل الأجهزة» (للقائد، صلاحية users): جلساته الصادرة قبل الآن لا تصل لشيء */
export async function revokeStaffSessions(staffId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = staffIdSchema.safeParse(staffId);
  if (!parsed.success) return { ok: false, error: "الحساب غير صحيح." };
  try {
    const { db } = await requireStaff("users", { onFail: "throw" });
    await db.rpc("staff_revoke_sessions", { p_staff: parsed.data });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: dbErrorText(error) };
  }
}
