import "server-only";
/**
 * قراءات وكتابات شاشات العملاء في لوحة التحكم (برومت v3.0 §5.7) بجلسة الموظف. القراءة كلها عبر دالتي
 * القاعدة admin_customers_search وadmin_customer_file: الجوال يُخفى جزئياً داخل الدالتين ما لم تكن للجلسة
 * view_full_phone، فما تعرضه الشاشات مخفي من المصدر. حد هذه الصلاحية العرض: RLS تحجب صفوفاً لا أعمدة،
 * فمشرف مكتب العمل يملك قراءة صف العميل (يحتاجه لمراسلته على واتساب)، وليست حاجزاً أمام حساب مشرف
 * سيّئ النية (القرار 364). المندوب لا يقرأ صف العميل أصلاً.
 * الملاحظات تُكتب بـRLS (author = الجلسة)، والحظر بدالة set_customer_blocked (صلاحية الاعتماد، وتسجّل).
 */
import { CUSTOMERS_PAGE_SIZE, type CustomerFilter } from "@/lib/validation/admin/customers";
import type { Executor } from "../exec/types";
import type { AdminCustomerFile, AdminCustomersPage, CustomerNotesRow, CustomersRow } from "../types";

export async function searchCustomers(db: Executor, query: { q: string; filter: CustomerFilter; page: number }): Promise<AdminCustomersPage> {
  return db.rpc("admin_customers_search", {
    p_query: query.q || null,
    p_blocked: query.filter === "blocked" ? true : query.filter === "ok" ? false : null,
    p_limit: CUSTOMERS_PAGE_SIZE,
    p_offset: (query.page - 1) * CUSTOMERS_PAGE_SIZE,
  });
}

/** ملف العميل، أو null إن لم يوجد (not_found من القاعدة) */
export async function loadCustomerFile(db: Executor, customerId: string): Promise<AdminCustomerFile | null> {
  try {
    return await db.rpc("admin_customer_file", { p_customer: customerId });
  } catch (error) {
    if (error && typeof error === "object" && "dbMessage" in error && (error as { dbMessage: string }).dbMessage === "not_found") return null;
    throw error;
  }
}

export async function insertCustomerNote(db: Executor, input: { customerId: string; body: string; authorId: string }): Promise<CustomerNotesRow> {
  const [row] = await db.insert("customer_notes", { customer_id: input.customerId, body: input.body, author: input.authorId });
  return row;
}

export async function setCustomerBlocked(db: Executor, input: { customerId: string; blocked: boolean; reason: string | null }): Promise<CustomersRow> {
  return db.rpc("set_customer_blocked", { p_customer: input.customerId, p_blocked: input.blocked, p_reason: input.reason });
}
