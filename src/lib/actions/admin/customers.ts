"use server";
/**
 * Server Actions شاشات العملاء (برومت v3.0 §5.7). الترتيب في كل نداء (خطة v3.0 §8): تحقق zod، ثم الجلسة
 * (القائد أو المشرف، لا المندوب)، ثم القاعدة التي تتحقق مرة ثانية: الملاحظة بـRLS (الكاتب = الجلسة)،
 * والحظر بدالة set_customer_blocked (صلاحية الاعتماد، وتسجَّل في سجل النشاط). لا تمس الموقع فلا revalidateContent.
 */
import { unstable_rethrow } from "next/navigation";
import { insertCustomerNote, setCustomerBlocked } from "@/lib/db/admin/customers";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { DbError } from "@/lib/db/exec/types";
import { requireStaff } from "@/lib/db/session";
import { addNoteSchema, firstCustomerIssue, setBlockedSchema } from "@/lib/validation/admin/customers";

export interface CustomerActionFailure {
  ok: false;
  error: string;
  code: string;
  field?: string | null;
}
export type CustomerActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | CustomerActionFailure;

function failure(scope: string, error: unknown): CustomerActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (e.code !== "42501" && e.code !== "PT401" && e.code !== "PT404") console.error(`[admin:customers] ${scope}`, e.code, String(e.dbMessage));
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

/** القائد والمشرف فقط: المندوب لا يرى العملاء */
async function requireDesk() {
  const context = await requireStaff(undefined, { onFail: "throw" });
  if (context.staff.role === "agent") throw new DbError("forbidden", "42501", "customers");
  return context;
}

export async function addCustomerNote(input: unknown): Promise<CustomerActionResult<{ note: { id: string; body: string; author_name: string; created_at: string } }>> {
  const parsed = addNoteSchema.safeParse(input);
  if (!parsed.success) {
    const issue = firstCustomerIssue(parsed.error);
    return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
  }
  try {
    const { db, staff } = await requireDesk();
    const row = await insertCustomerNote(db, { customerId: parsed.data.customer_id, body: parsed.data.body, authorId: staff.id });
    return { ok: true, note: { id: row.id, body: row.body, author_name: staff.display_name, created_at: row.created_at } };
  } catch (error) {
    return failure("addCustomerNote", error);
  }
}

export async function setCustomerBlockedAction(input: unknown): Promise<CustomerActionResult<{ blocked: boolean; blocked_reason: string | null }>> {
  const parsed = setBlockedSchema.safeParse(input);
  if (!parsed.success) {
    const issue = firstCustomerIssue(parsed.error);
    return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
  }
  try {
    // الحظر بصلاحية الاعتماد: نفحصها هنا وتفحصها القاعدة
    const { db } = await requireStaff("approve", { onFail: "throw" });
    const row = await setCustomerBlocked(db, { customerId: parsed.data.customer_id, blocked: parsed.data.blocked, reason: parsed.data.blocked ? (parsed.data.reason ?? "").trim() : null });
    return { ok: true, blocked: row.blocked, blocked_reason: row.blocked_reason };
  } catch (error) {
    return failure("setCustomerBlocked", error);
  }
}
