"use server";
/**
 * مصادر البحث الشامل (برومت v3.0 §5.1) نقاطَ نهاية عامة في الواقع، فكل واحدة تتحقق بنفسها: تحقق zod من
 * النص، ثم جلسة الموظف (requireStaff، والمشرف والقائد والمندوب)، ثم القراءة بـRLS. التصنيف (رمز طلب أو
 * جوال أو رقم تتبع) يُعاد حسابه في الخادم من النص وحده فلا يُصدَّق ما يرسله المتصفح. تُجمع في
 * src/components/admin/search/sources.ts وتُمرَّر من layout اللوحة.
 */
import { unstable_rethrow } from "next/navigation";
import { buildSearchQuery, type AdminSearchQuery, type AdminSearchResult } from "@/components/admin/shell/search";
import { searchCustomers, searchOrders, searchParts, searchShipments } from "@/lib/db/admin/search";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { requireStaff, type StaffContext } from "@/lib/db/session";
import { searchSchema } from "@/lib/validation/admin/today";

async function run(
  input: AdminSearchQuery,
  fn: (context: StaffContext, query: AdminSearchQuery) => Promise<AdminSearchResult[]>,
): Promise<AdminSearchResult[]> {
  const parsed = searchSchema.safeParse({ text: input?.text });
  if (!parsed.success) return [];
  try {
    const context = await requireStaff(undefined, { onFail: "throw" });
    return await fn(context, buildSearchQuery(parsed.data.text));
  } catch (error) {
    unstable_rethrow(error);
    throw new Error(dbErrorText(toDbError(error)));
  }
}

export async function searchOrdersAction(query: AdminSearchQuery): Promise<AdminSearchResult[]> {
  return run(query, ({ db, staff }, q) => searchOrders(db, q, staff));
}

export async function searchCustomersAction(query: AdminSearchQuery): Promise<AdminSearchResult[]> {
  return run(query, ({ db, staff }, q) => searchCustomers(db, q, staff));
}

export async function searchShipmentsAction(query: AdminSearchQuery): Promise<AdminSearchResult[]> {
  return run(query, ({ db }, q) => searchShipments(db, q));
}

export async function searchPartsAction(query: AdminSearchQuery): Promise<AdminSearchResult[]> {
  return run(query, ({ db, staff }, q) => searchParts(db, q, staff));
}
