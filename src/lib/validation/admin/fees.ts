/**
 * مخططات صفحة رسوم الشحن (برومت v3.0 §5.4). المبالغ ريال يكتبه القائد وتُحفظ هللة بلا كسور، والأوزان
 * بالكيلو والأبعاد بالسنتيمتر، والأرقام تُقبل لاتينية أو عربية. رسائل الخطأ عربية تظهر بجانب الحقل.
 */
import { z } from "zod";
import { latinDigits, parseRiyalToHalalas } from "@/lib/xlsx/money";

export const FEE_MESSAGES = {
  name: "اكتب اسم المنطقة (حتى 60 حرفاً)",
  fee: "اكتب الرسم بالريال: رقم بمنزلتين كحد أقصى",
  weight: "اكتب الحد الأعلى بالكيلو: رقم أكبر من صفر",
  dimension: "اكتب رقماً أكبر من صفر",
  box_all: "اكتب الطول والعرض والارتفاع والوزن كلها، أو اتركها كلها فاضية",
  policy: "اختر مسار الشحن",
} as const;

/** نص أو رقم موجب بمنزلتين عشريتين كحد أقصى → رقم، أو null إن لم يصح */
export function parsePositiveDecimal(input: unknown, max: number): number | null {
  if (typeof input === "number") return Number.isFinite(input) && input > 0 && input <= max && Math.abs(input * 100 - Math.round(input * 100)) < 1e-6 ? Math.round(input * 100) / 100 : null;
  if (typeof input !== "string") return null;
  const text = latinDigits(input).replace(/[\s,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const n = Number(text);
  return n > 0 && n <= max ? n : null;
}

export const MAX_RATE_KG = 5000;
export const MAX_DIMENSION_CM = 500;
export const MAX_BOX_KG = 1000;

const id = z.string().regex(/^[a-z0-9_-]{1,60}$/, { message: "المعرّف غير صحيح" });

export const zoneSaveSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1, { message: FEE_MESSAGES.name }).max(60, { message: FEE_MESSAGES.name }),
});

export const zoneDeleteSchema = z.object({ id });

const rateBase = {
  lane: z.enum(["parcel", "freight"]),
  /** نص الحد الأعلى بالكيلو */
  max_weight_kg: z.union([z.string(), z.number()]).transform((v, ctx) => {
    const n = parsePositiveDecimal(v, MAX_RATE_KG);
    if (n === null) ctx.addIssue({ code: "custom", message: FEE_MESSAGES.weight });
    return n ?? 0;
  }),
  /** الرسم بالريال → هللة */
  fee: z.union([z.string(), z.number()]).transform((v, ctx) => {
    const parsed = parseRiyalToHalalas(v);
    if (!parsed.ok) ctx.addIssue({ code: "custom", message: FEE_MESSAGES.fee });
    return parsed.ok ? parsed.halalas : 0;
  }),
};

export const rateSaveSchema = z.object({
  id: z.string().uuid().optional(),
  fee_zone_id: id,
  ...rateBase,
});

export const rateDeleteSchema = z.object({ id: z.string().uuid() });

const dimension = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const n = parsePositiveDecimal(v, MAX_DIMENSION_CM);
  if (n === null) ctx.addIssue({ code: "custom", message: FEE_MESSAGES.dimension });
  return n ?? 0;
});

const boxWeight = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const n = parsePositiveDecimal(v, MAX_BOX_KG);
  if (n === null) ctx.addIssue({ code: "custom", message: FEE_MESSAGES.dimension });
  return n ?? 0;
});

export const partShippingSchema = z.object({
  key: z.string().min(1).max(80),
  ship_policy: z.enum(["ship", "ground_only", "freight", "centre_only"], { message: FEE_MESSAGES.policy }),
  separate_carton: z.boolean(),
  carrier_approval_required: z.boolean(),
  /** null = بلا كرتون افتراضي */
  default_box: z.object({ l: dimension, w: dimension, h: dimension, weight_kg: boxWeight }).nullable(),
});

export type PartShippingInput = z.input<typeof partShippingSchema>;

/** أول رسالة خطأ ومعها اسم الحقل */
export function firstFeeIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  return { message: issue?.message ?? "البيانات غير صحيحة", field: issue ? issue.path.join(".") || null : null };
}
