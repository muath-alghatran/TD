import "server-only";
/**
 * حسابات الدخول للموظفين من شاشة المستخدمين (برومت v3.0 §5.9، للقائد بصلاحية users): إنشاء حساب الدخول
 * باسم المستخدم (البريد الاصطناعي) وكلمة مرور مؤقتة، وإعادة تعيين كلمة المرور، وحذف تطبيق التحقق لمن فقد
 * جواله، وحذف الحساب (تراجع إن فشل صف staff). في Supabase بالمفتاح السري (Auth Admin API، القرار 314)،
 * وفي القاعدة المحلية بجدولي الدخول المحليين.
 *
 * صف staff وصلاحياته وmust_change_password يكتبها القائد بجلسته (RLS وسجل النشاط)، لا هنا. وبعد إعادة
 * تعيين كلمة المرور: must_change_password = true، و«أخرجه من كل الأجهزة» (staff_revoke_sessions).
 *
 * كل دالة مصدَّرة تتحقق بنفسها من القائد (requireStaff('users')) قبل أي شيء، والدوال *For بلا فحص للاختبار.
 */
import { randomUUID } from "node:crypto";
import { dbDriver } from "../driver";
import { DbError } from "../exec/types";
import { requireStaff } from "../session";
import { staffEmail } from "./constants";

async function local() {
  const [{ localDb }, password] = await Promise.all([import("../local/instance"), import("../local/password")]);
  return { db: await localDb(), hash: password.hashLocalPassword };
}

async function admin() {
  return (await import("../supabase/clients")).adminClient();
}

function authError(error: { message?: string; code?: string; status?: number } | null, fallback: string): DbError {
  return new DbError(error?.code === "email_exists" || error?.code === "user_already_exists" ? "duplicate_username" : fallback, String(error?.status ?? "P0001"));
}

/* ───────────── بلا فحص (للاختبار ولما بعد requireStaff) ───────────── */

export async function createStaffLoginFor(username: string, password: string): Promise<{ userId: string }> {
  const email = staffEmail(username);
  if (dbDriver() === "supabase") {
    const { data, error } = await (await admin()).auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { staff: true } });
    if (error || !data.user) throw authError(error, "create_login_failed");
    return { userId: data.user.id };
  }
  const { db, hash } = await local();
  const exists = await db.query("select 1 from auth.users where lower(email) = lower($1)", [email]);
  if (exists.length) throw new DbError("duplicate_username", "23505");
  const userId = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [userId, email]);
  await db.query("insert into auth.passwords (user_id, password_hash) values ($1, $2)", [userId, await hash(password)]);
  return { userId };
}

export async function setStaffLoginPasswordFor(userId: string, password: string): Promise<void> {
  if (dbDriver() === "supabase") {
    const { error } = await (await admin()).auth.admin.updateUserById(userId, { password });
    if (error) throw authError(error, "password_reset_failed");
    return;
  }
  const { db, hash } = await local();
  await db.query(
    `insert into auth.passwords (user_id, password_hash) values ($1, $2)
     on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now()`,
    [userId, await hash(password)],
  );
}

export async function clearStaffMfaFor(userId: string): Promise<void> {
  if (dbDriver() === "supabase") {
    const client = await admin();
    const { data, error } = await client.auth.admin.mfa.listFactors({ userId });
    if (error) throw authError(error, "mfa_reset_failed");
    for (const factor of data?.factors ?? []) {
      const res = await client.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
      if (res.error) throw authError(res.error, "mfa_reset_failed");
    }
    return;
  }
  const { db } = await local();
  await db.query("delete from auth.mfa_factors where user_id = $1", [userId]);
}

export async function deleteStaffLoginFor(userId: string): Promise<void> {
  if (dbDriver() === "supabase") {
    const { error } = await (await admin()).auth.admin.deleteUser(userId);
    if (error) throw authError(error, "delete_login_failed");
    return;
  }
  const { db } = await local();
  await db.query("delete from auth.users where id = $1", [userId]);
}

/* ───────────── للقائد (صلاحية users) ───────────── */

/** حساب دخول جديد باسم المستخدم وكلمة مرور مؤقتة؛ ثم يُدرج القائد صف staff بالمعرّف نفسه بجلسته */
export async function createStaffLogin(username: string, password: string): Promise<{ userId: string }> {
  await requireStaff("users", { onFail: "throw" });
  return createStaffLoginFor(username, password);
}

/** كلمة مرور مؤقتة جديدة؛ ثم must_change_password = true و«أخرجه من كل الأجهزة» */
export async function setStaffLoginPassword(userId: string, password: string): Promise<void> {
  await requireStaff("users", { onFail: "throw" });
  return setStaffLoginPasswordFor(userId, password);
}

/** يحذف تطبيق التحقق (فقد جواله): يسجّل من جديد في دخوله التالي إن كان مفروضاً عليه */
export async function clearStaffMfa(userId: string): Promise<void> {
  await requireStaff("users", { onFail: "throw" });
  return clearStaffMfaFor(userId);
}

/** يحذف حساب الدخول (تراجع عن إنشاء لم يكتمل؛ الموظف القائم يُعطَّل لا يُحذف) */
export async function deleteStaffLogin(userId: string): Promise<void> {
  await requireStaff("users", { onFail: "throw" });
  return deleteStaffLoginFor(userId);
}
