"use server";
/**
 * Server Actions شاشات المستخدمين (برومت v3.0 §5.9، للقائد وحده). الترتيب في كل نداء (خطة v3.0 §8): تحقق
 * zod، ثم requireLeader (القائد بتطبيق التحقق، وغيره يُرفض هنا)، ثم حساب الدخول (createStaffLogin وأخواتها
 * بالمفتاح السري، القرار 315) ودوال القاعدة التي تتحقق مرة ثانية (has_permission('users') وRLS). كلمة
 * المرور المؤقتة تتولد في الخادم وتُرجَع في هذا الرد وحده ولا تُسجَّل في أي سجل ولا تُخزَّن. لا تمس الموقع
 * فلا revalidateContent. «أخرجه من كل الأجهزة» هي revokeStaffSessions في src/lib/actions/auth.ts.
 */
import { unstable_rethrow } from "next/navigation";
import { clearStaffMfa, createStaffLogin, deleteStaffLogin, setStaffLoginPassword } from "@/lib/db/auth/staff-accounts";
import { generateTempPassword } from "@/lib/db/admin/users";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { DbError, eq, type Executor } from "@/lib/db/exec/types";
import { requireLeader } from "@/lib/db/session";
import {
  createStaffSchema,
  firstUserIssue,
  savePermissionsSchema,
  setActiveSchema,
  setMfaRequiredSchema,
  staffTargetSchema,
} from "@/lib/validation/admin/users";

export interface UserActionFailure {
  ok: false;
  error: string;
  code: string;
  field?: string | null;
}
export type UserActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | UserActionFailure;

function invalid(error: import("zod").ZodError): UserActionFailure {
  const issue = firstUserIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): UserActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  // المنع والتكرار متوقعان؛ وغيرهما عيب يُسجَّل بلا قيم
  if (e.code !== "42501" && e.code !== "PT401" && e.code !== "PT404" && e.code !== "23505" && e.code !== "22023") {
    console.error(`[admin:users] ${scope}`, e.code, String(e.dbMessage));
  }
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

/**
 * حساب الدخول يُكتب بالمفتاح السري لأي معرّف، فيُتحقق أولاً أن المعرّف موظف: لا تُضبط كلمة مرور ولا يُحذف
 * تطبيق تحقق لحساب عميل.
 */
async function assertStaffTarget(db: Executor, staffId: string): Promise<void> {
  const row = await db.selectOne("staff", { columns: ["id"], filters: [eq("id", staffId)] });
  if (!row) throw new DbError("not_found", "PT404", "staff");
}

/** أنشئ مشرفاً: حساب الدخول ثم صف staff وصلاحياته معاً. فشل الثاني يلغي الأول فلا يبقى حساب يتيم */
export async function createStaffAction(input: unknown): Promise<UserActionResult<{ id: string; username: string; password: string }>> {
  const parsed = createStaffSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const password = generateTempPassword();
    const { userId } = await createStaffLogin(v.username, password);
    try {
      await db.rpc("admin_staff_create", {
        p_id: userId,
        p_username: v.username,
        p_display_name: v.display_name,
        p_role: v.role,
        p_mfa_required: v.mfa_required,
        p_permissions: v.role === "supervisor" ? v.permissions : [],
      });
    } catch (error) {
      await deleteStaffLogin(userId).catch((e) => console.error("[admin:users] تعذّر التراجع عن حساب الدخول", e instanceof Error ? e.message : e));
      throw error;
    }
    return { ok: true, id: userId, username: v.username, password };
  } catch (error) {
    return failure("createStaff", error);
  }
}

export async function saveStaffPermissionsAction(input: unknown): Promise<UserActionResult<{ permissions: string[] }>> {
  const parsed = savePermissionsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const saved = await db.rpc("admin_staff_save_permissions", { p_staff: parsed.data.staff_id, p_permissions: parsed.data.permissions });
    return { ok: true, permissions: saved };
  } catch (error) {
    return failure("saveStaffPermissions", error);
  }
}

export async function setStaffActiveAction(input: unknown): Promise<UserActionResult<{ active: boolean }>> {
  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const row = await db.rpc("admin_staff_set_active", { p_staff: parsed.data.staff_id, p_active: parsed.data.active });
    return { ok: true, active: row.active };
  } catch (error) {
    return failure("setStaffActive", error);
  }
}

export async function setStaffMfaRequiredAction(input: unknown): Promise<UserActionResult<{ mfa_required: boolean }>> {
  const parsed = setMfaRequiredSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const row = await db.rpc("admin_staff_set_mfa_required", { p_staff: parsed.data.staff_id, p_required: parsed.data.required });
    return { ok: true, mfa_required: row.mfa_required };
  } catch (error) {
    return failure("setStaffMfaRequired", error);
  }
}

/** كلمة مرور مؤقتة جديدة: تُطلب تغييرها في دخوله التالي، ويخرج من كل أجهزته. تُرجَع مرة واحدة */
export async function resetStaffPasswordAction(input: unknown): Promise<UserActionResult<{ password: string }>> {
  const parsed = staffTargetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await assertStaffTarget(db, parsed.data.staff_id);
    const password = generateTempPassword();
    await setStaffLoginPassword(parsed.data.staff_id, password);
    await db.rpc("admin_staff_after_password_reset", { p_staff: parsed.data.staff_id });
    return { ok: true, password };
  } catch (error) {
    return failure("resetStaffPassword", error);
  }
}

/** يحذف تطبيق التحقق عند من فقد جواله: يسجّله من جديد في دخوله التالي */
export async function clearStaffMfaAction(input: unknown): Promise<UserActionResult> {
  const parsed = staffTargetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await assertStaffTarget(db, parsed.data.staff_id);
    await clearStaffMfa(parsed.data.staff_id);
    return { ok: true };
  } catch (error) {
    return failure("clearStaffMfa", error);
  }
}
