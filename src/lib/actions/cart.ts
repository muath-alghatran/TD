"use server";
/**
 * Server Actions السلة (برومت v3.0 §4.3): سلة الضيف على جهازه، وبعد الدخول في جدول carts بجلسته (RLS).
 * - loadCart(items): الجداول العامة لبنود السلة (أسماؤها وأسعارها وأهلية شحنها والمدن والرسوم)، يحسب
 *   منها المتصفح المعاينة. قراءة عامة مخزنة بوسومها، بلا جلسة.
 * - syncCart(guest): عند الدخول تُدمج سلة الجهاز في سلة الحساب (المشترك بالكمية الأكبر) وترجع السلة.
 * - saveCart(items): بعد كل تعديل والعميل داخل تُكتب سلته كما هي.
 * كل مدخل يمر بـ parseCartItems (zod): البند غير الصالح يُترك، والسعر لا يُقبل من المتصفح أبداً.
 */
import { loadOrderTables, mergeAccountCart, namedLines, saveAccountCart, type CartLine, type OrderTables } from "@/lib/db/orders";
import { toDbError } from "@/lib/db/errors";
import { sessionExecutor } from "@/lib/db/exec";
import { getSession } from "@/lib/db/session";
import { parseCartItems } from "@/lib/validation/order";

export type LoadCartResult = { ok: true; tables: OrderTables } | { ok: false };

/** جداول معاينة السلة لبنودها — للضيف والداخل معاً */
export async function loadCart(items: unknown): Promise<LoadCartResult> {
  try {
    return { ok: true, tables: await loadOrderTables(parseCartItems(items)) };
  } catch (error) {
    console.error("[cart] تعذّرت قراءة جداول السلة", toDbError(error).code);
    return { ok: false };
  }
}

export type SyncCartResult =
  | { ok: true; customer_id: string; items: CartLine[] }
  /** signed_out: لا جلسة عميل (السلة تبقى على الجهاز) · failed: تعذّرت القاعدة (تُعاد المحاولة لاحقاً) */
  | { ok: false; reason: "signed_out" | "failed" };

/** الدمج عند الدخول: سلة الجهاز تنضم لسلة الحساب، وترجع السلة الموحدة بأسماء قطعها */
export async function syncCart(guest: unknown): Promise<SyncCartResult> {
  const session = await getSession();
  if (session.kind !== "customer") return { ok: false, reason: "signed_out" };
  try {
    const db = await sessionExecutor();
    const merged = await mergeAccountCart(db, session.customer.id, parseCartItems(guest));
    const tables = merged.length > 0 ? await loadOrderTables(merged) : null;
    return { ok: true, customer_id: session.customer.id, items: tables ? namedLines(merged, tables) : [] };
  } catch (error) {
    console.error("[cart] تعذّر دمج السلة", toDbError(error).code);
    return { ok: false, reason: "failed" };
  }
}

/** يكتب سلة الحساب كما هي على الجهاز (بعد الإضافة أو تعديل الكمية أو الحذف) */
export async function saveCart(items: unknown): Promise<{ ok: boolean }> {
  const session = await getSession();
  if (session.kind !== "customer") return { ok: false };
  try {
    await saveAccountCart(await sessionExecutor(), session.customer.id, parseCartItems(items));
    return { ok: true };
  } catch (error) {
    console.error("[cart] تعذّر حفظ السلة", toDbError(error).code);
    return { ok: false };
  }
}
