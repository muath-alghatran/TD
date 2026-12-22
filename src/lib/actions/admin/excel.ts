"use server";
/**
 * Server Actions صفحة Excel (برومت v3.0 §5.4، القرار 311) — للقائد وحده بتطبيق التحقق. الترتيب (خطة §8):
 * تحقق zod، ثم requireLeader، ثم القاعدة. الاعتماد يمر بدالة apply_price_batch وحدها (تتحقق من الصلاحية
 * والمفاتيح مرة ثانية، وتطبّق الدفعة كلها أو لا شيء، وتسجّل كل تغيير بمعرّف الدفعة ومصدر excel)، ثم
 * revalidateContent بوسم الأسعار فيتحدث الموقع بلا نشر.
 * الملف يُقرأ في المتصفح وتصل الخادم صفوفه (حد جسم الـServer Action 1 ميجا)، والخادم يعيد التحقق منها كلها.
 */
import { unstable_rethrow } from "next/navigation";
import { TAGS } from "@/lib/data/tags";
import { loadPriceBook, planPriceImport } from "@/lib/db/admin/excel";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { revalidateContent } from "@/lib/db/revalidate";
import { requireLeader } from "@/lib/db/session";
import { excelApplySchema, excelRowsSchema } from "@/lib/validation/admin/excel";
import { writeXlsx } from "@/lib/xlsx";
import { PRICE_COLUMN_WIDTHS, PRICE_SHEET_NAME, priceSheetCells, type PriceSheetResult } from "@/lib/xlsx/prices";

export interface ExcelActionFailure {
  ok: false;
  error: string;
  code: string;
}

export type ExcelActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | ExcelActionFailure;

function failure(scope: string, error: unknown): ExcelActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (e.code !== "42501" && e.code !== "22023" && e.code !== "PT401") console.error(`[admin:excel] ${scope}`, e.code, String(e.dbMessage));
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

/** ملف الأسعار الحالي: بايتات xlsx بترميز base64 واسم الملف (التاريخ بتوقيت الرياض) */
export async function exportPricesAction(): Promise<ExcelActionResult<{ filename: string; base64: string; rows: number }>> {
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const book = await loadPriceBook(db);
    const bytes = writeXlsx([{ name: PRICE_SHEET_NAME, rows: priceSheetCells(book.rows, book.grades), widths: [...PRICE_COLUMN_WIDTHS] }]);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    return { ok: true, filename: `trust-drive-prices-${day}.xlsx`, base64: Buffer.from(bytes).toString("base64"), rows: book.rows.length };
  } catch (error) {
    return failure("export", error);
  }
}

export type ExcelPreview = Pick<PriceSheetResult, "fileErrors" | "errors" | "diff" | "counts"> & { fingerprint: string };

/** معاينة: التحقق والفروقات القديم ← الجديد. لا يكتب شيئاً */
export async function previewPricesImportAction(input: unknown): Promise<ExcelActionResult<{ preview: ExcelPreview }>> {
  const parsed = excelRowsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "الملف غير مفهوم.", code: "invalid_entry" };
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const { result, fingerprint } = await planPriceImport(db, parsed.data.rows);
    return { ok: true, preview: { fileErrors: result.fileErrors, errors: result.errors.slice(0, 500), diff: result.diff, counts: result.counts, fingerprint } };
  } catch (error) {
    return failure("preview", error);
  }
}

/** اعتماد: يعيد التحقق، ويرفض إن تغيّرت الأسعار بعد المعاينة، ثم يطبّق الدفعة كلها أو لا شيء */
export async function applyPricesImportAction(input: unknown): Promise<ExcelActionResult<{ batch_id: string; rows: number; changes: number }>> {
  const parsed = excelApplySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "الملف غير مفهوم.", code: "invalid_entry" };
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const plan = await planPriceImport(db, parsed.data.rows);
    if (plan.result.fileErrors.length > 0) return { ok: false, error: plan.result.fileErrors[0], code: "invalid_entry" };
    if (plan.result.errors.length > 0) return { ok: false, error: "الملف فيه أخطاء، صحّحها وارفعه من جديد.", code: "invalid_entry" };
    if (plan.batch.length === 0) return { ok: false, error: "ما فيه تغييرات تُعتمد: الملف مطابق للأسعار الحالية.", code: "no_changes" };
    if (plan.fingerprint !== parsed.data.fingerprint) {
      return { ok: false, error: "الأسعار تغيّرت بعد المعاينة. ارفع الملف من جديد وراجع الفروقات.", code: "stale_preview" };
    }
    const done = await db.rpc("apply_price_batch", { p_rows: plan.batch });
    try {
      await revalidateContent([TAGS.prices]);
    } catch (error) {
      unstable_rethrow(error);
      console.error("[admin:excel] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
    }
    return { ok: true, batch_id: done.batch_id, rows: done.rows, changes: done.changes };
  } catch (error) {
    return failure("apply", error);
  }
}
