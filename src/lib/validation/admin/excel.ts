/**
 * مخططات استيراد Excel (برومت v3.0 §5.4). الملف يُقرأ في المتصفح (src/lib/xlsx) وتصل الخادم صفوفه خاناتٍ
 * بسيطة؛ فالتحقق الحقيقي (المفاتيح والجودات والأجيال والأسعار) يجري في الخادم على الكتالوج الحالي، وهذا
 * المخطط يضبط الشكل والحجم فقط.
 */
import { z } from "zod";
import { MAX_PRICE_ROWS } from "@/lib/xlsx/prices";

export const EXCEL_MESSAGES = {
  rows: "الملف ما فيه صفوف يمكن قراءتها.",
  too_many: "الملف فيه صفوف أكثر من المسموح.",
  cell: "في الملف خانة غير مفهومة.",
} as const;

const cell = z.union([z.string().max(600), z.number().finite(), z.boolean(), z.null()]);

export const excelRowsSchema = z.object({
  rows: z
    .array(z.array(cell).max(40), { message: EXCEL_MESSAGES.rows })
    .min(1, { message: EXCEL_MESSAGES.rows })
    .max(MAX_PRICE_ROWS + 1, { message: EXCEL_MESSAGES.too_many }),
});

export const excelApplySchema = excelRowsSchema.extend({
  /** بصمة الفروقات كما عُرضت في المعاينة: إن تغيّرت الأسعار بعدها يُرفض الاعتماد */
  fingerprint: z.string().regex(/^[0-9a-f]{40}$/),
});

export type ExcelRowsInput = z.infer<typeof excelRowsSchema>;
