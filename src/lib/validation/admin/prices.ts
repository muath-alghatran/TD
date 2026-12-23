/**
 * مدخلات شاشات الأسعار في لوحة التحكم (برومت v3.0 §5.4، والقرارات 3 و5 و13): تحقق zod في الخادم أولاً
 * (خطة v3.0 §8)، ثم الجلسة (القائد بتطبيق التحقق)، ثم دالة القاعدة. المتصفح يستعمل الدوال الصافية نفسها
 * لتحويل ما يكتبه القائد (ريال بأرقام عربية أو لاتينية) إلى هللات بلا كسور عشرية عائمة.
 * بلا server-only: الأنواع والمخططات آمنة للمتصفح.
 */
import { z } from "zod";

export const PRICE_ITEM_TYPES = ["part", "labor", "key_set", "tasfiya", "tow"] as const;
export type PriceItemTypeInput = (typeof PRICE_ITEM_TYPES)[number];

/** أعلى سعر يُقبل: 999,999.99 ريال */
export const MAX_PRICE_HALALAS = 99_999_999;
export const MAX_WARRANTY_MONTHS = 120;
export const MAX_TOW_BANDS = 40;
export const MAX_TOW_KM = 5000;

export const PRICE_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  price: "اكتب السعر بالريال: أرقام فقط، وهللتان على الأكثر",
  price_max: "السعر أكبر من الحد: 999,999.99 ريال",
  cost: "اكتب التكلفة بالريال: أرقام فقط، وهللتان على الأكثر",
  warranty: "مدة الضمان بالأشهر: رقم صحيح من 0 إلى 120",
  nothing: "ما تغيّر شيء",
  scope: "اختر لمن يُحفظ السعر",
  vehicle: "اختر الموديل",
  band_label: "اكتب اسم الشريحة (حتى 60 حرفاً)",
  band_from: "بداية الشريحة بالكيلومتر: رقم صحيح من 0",
  band_to: "نهاية الشريحة أكبر من بدايتها، أو اتركها فارغة لآخر شريحة",
  band_overlap: "الشرائح متداخلة: كل شريحة تبدأ من نهاية اللي قبلها",
  band_open: "«فأكثر» لآخر شريحة فقط في كل نطاق",
  band_key: "مفتاح الشريحة مكرر",
  bands_max: "الشرائح أكثر من 40",
} as const;

/* ───────────── تحويل ما يكتبه القائد ───────────── */

/**
 * أرقام عربية أو فارسية ← لاتينية، وبلا مسافات، والفاصلة العشرية العربية نقطة. فواصل الآلاف تُقبل في
 * مواضعها فقط («1,250»)، فلا تُقرأ «850,5» على أنها 8505: ترجع null لما لا يُفهم.
 */
function cleanNumber(input: string): string | null {
  const text = input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s\u200e\u200f]/g, "")
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
  if (!text.includes(",")) return text;
  return /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text) ? text.replace(/,/g, "") : null;
}

export type ParsedAmount = { ok: true; halalas: number | null } | { ok: false; reason: "format" | "max" };

/**
 * «850» ← 85000 · «1,250.5» ← 125050 · «» ← null (بلا سعر). الحساب على النص لا على الكسور العائمة،
 * فلا يصير 19.99 ريال 1998 هللة.
 */
export function parseSarInput(input: string): ParsedAmount {
  const text = cleanNumber(input);
  if (text === "") return { ok: true, halalas: null };
  const match = text === null ? null : /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return { ok: false, reason: "format" };
  const halalas = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (halalas > MAX_PRICE_HALALAS) return { ok: false, reason: "max" };
  return { ok: true, halalas };
}

/** قيمة حقل السعر من الهللات: 85000 ← «850» · 125050 ← «1250.50» · null ← «» */
export function halalasToInput(halalas: number | null | undefined): string {
  if (halalas == null) return "";
  const whole = Math.trunc(halalas / 100);
  const rest = halalas % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, "0")}`;
}

export type ParsedMonths = { ok: true; months: number | null } | { ok: false };

/** «12» ← 12 · «» ← null (من جدول الضمان) */
export function parseMonthsInput(input: string): ParsedMonths {
  const text = cleanNumber(input);
  if (text === "") return { ok: true, months: null };
  if (text === null || !/^\d{1,3}$/.test(text)) return { ok: false };
  const months = Number(text);
  return months <= MAX_WARRANTY_MONTHS ? { ok: true, months } : { ok: false };
}

export type ParsedKm = { ok: true; km: number | null } | { ok: false };

/** كيلومترات الشريحة: رقم صحيح من 0 إلى 5000، والفارغ null */
export function parseKmInput(input: string): ParsedKm {
  const text = cleanNumber(input);
  if (text === "") return { ok: true, km: null };
  if (text === null || !/^\d{1,4}$/.test(text)) return { ok: false };
  const km = Number(text);
  return km <= MAX_TOW_KM ? { ok: true, km } : { ok: false };
}

/* ───────────── المخططات ───────────── */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const itemRef = z.string({ error: PRICE_MESSAGES.invalid }).trim().min(1, { error: PRICE_MESSAGES.invalid }).max(120, { error: PRICE_MESSAGES.invalid });
const gradeKey = z.string({ error: PRICE_MESSAGES.invalid }).trim().min(1, { error: PRICE_MESSAGES.invalid }).max(20, { error: PRICE_MESSAGES.invalid }).nullable();
const generationId = z.string({ error: PRICE_MESSAGES.invalid }).trim().min(1, { error: PRICE_MESSAGES.invalid }).max(80, { error: PRICE_MESSAGES.invalid }).nullable();
const halalas = (message: string) =>
  z
    .number({ error: message })
    .int({ error: message })
    .min(0, { error: message })
    .max(MAX_PRICE_HALALAS, { error: PRICE_MESSAGES.price_max });
const months = z
  .number({ error: PRICE_MESSAGES.warranty })
  .int({ error: PRICE_MESSAGES.warranty })
  .min(0, { error: PRICE_MESSAGES.warranty })
  .max(MAX_WARRANTY_MONTHS, { error: PRICE_MESSAGES.warranty });

/** الحقل الموجود يُكتب وnull يمسحه، والغائب لا يتغير (مثل set_price) */
export const priceValuesSchema = z
  .strictObject(
    {
      price: halalas(PRICE_MESSAGES.price).nullable().optional(),
      warranty_months: months.nullable().optional(),
      available: z.boolean({ error: PRICE_MESSAGES.invalid }).nullable().optional(),
    },
    { error: PRICE_MESSAGES.invalid },
  )
  .refine((v) => v.price !== undefined || v.warranty_months !== undefined || v.available !== undefined, { error: PRICE_MESSAGES.nothing });

export type PriceValuesInput = z.infer<typeof priceValuesSchema>;

export const setPriceSchema = z.object({
  item_type: z.enum(PRICE_ITEM_TYPES, { error: PRICE_MESSAGES.invalid }),
  item_ref: itemRef,
  grade: gradeKey,
  /** null = السعر العام */
  generation_id: generationId,
  values: priceValuesSchema,
});
export type SetPriceInput = z.infer<typeof setPriceSchema>;

/** «طبّق على كل أجيال الموديل»: للقطع وشغل اليد */
export const setModelPriceSchema = z.object({
  item_type: z.enum(["part", "labor"], { error: PRICE_MESSAGES.invalid }),
  item_ref: itemRef,
  grade: gradeKey,
  vehicle_slug: z.string({ error: PRICE_MESSAGES.vehicle }).trim().min(1, { error: PRICE_MESSAGES.vehicle }).max(80, { error: PRICE_MESSAGES.vehicle }),
  values: priceValuesSchema,
});
export type SetModelPriceInput = z.infer<typeof setModelPriceSchema>;

export const setCostSchema = z.object({
  price_id: z.string({ error: PRICE_MESSAGES.invalid }).regex(UUID, { error: PRICE_MESSAGES.invalid }),
  /** null يمسح التكلفة */
  cost: halalas(PRICE_MESSAGES.cost).nullable(),
});
export type SetCostInput = z.infer<typeof setCostSchema>;

export const PRICE_SCOPES = ["generation", "general", "request"] as const;

export const resolvePriceRequestSchema = z.object({
  price_request_id: z.string({ error: PRICE_MESSAGES.invalid }).regex(UUID, { error: PRICE_MESSAGES.invalid }),
  price: halalas(PRICE_MESSAGES.price),
  scope: z.enum(PRICE_SCOPES, { error: PRICE_MESSAGES.scope }),
  warranty_months: months.nullable().optional(),
});
export type ResolvePriceRequestInput = z.infer<typeof resolvePriceRequestSchema>;

export const TOW_BAND_KEY = /^[a-z0-9_:+-]{1,40}$/;

const km = (message: string) => z.number({ error: message }).int({ error: message }).min(0, { error: message }).max(MAX_TOW_KM, { error: message });

export const towBandSchema = z
  .object({
    key: z.string({ error: PRICE_MESSAGES.invalid }).regex(TOW_BAND_KEY, { error: PRICE_MESSAGES.invalid }),
    label: z.string({ error: PRICE_MESSAGES.band_label }).trim().min(1, { error: PRICE_MESSAGES.band_label }).max(60, { error: PRICE_MESSAGES.band_label }),
    scope: z.enum(["inside", "outside"], { error: PRICE_MESSAGES.invalid }),
    km_from: km(PRICE_MESSAGES.band_from),
    /** null = «فأكثر» */
    km_to: km(PRICE_MESSAGES.band_to).nullable(),
  })
  .refine((b) => b.km_to === null || b.km_to > b.km_from, { error: PRICE_MESSAGES.band_to, path: ["km_to"] });

export type TowBandInput = z.infer<typeof towBandSchema>;

/**
 * أول خلل في ترتيب الشرائح (نفس فحص set_tow_bands في القاعدة): في كل نطاق كل شريحة تبدأ عند نهاية التي
 * قبلها أو بعدها، و«فأكثر» آخر شريحة فقط، والمفتاح لا يتكرر. يرجع المفتاح والرسالة، أو null.
 */
export function towBandsIssue(bands: readonly TowBandInput[]): { key: string; message: string } | null {
  const seen = new Set<string>();
  for (const band of bands) {
    if (seen.has(band.key)) return { key: band.key, message: PRICE_MESSAGES.band_key };
    seen.add(band.key);
  }
  for (const scope of ["inside", "outside"] as const) {
    const ordered = bands.filter((b) => b.scope === scope).sort((a, b) => a.km_from - b.km_from || a.key.localeCompare(b.key));
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1];
      if (prev.km_to === null) return { key: prev.key, message: PRICE_MESSAGES.band_open };
      if (ordered[i].km_from < prev.km_to) return { key: ordered[i].key, message: PRICE_MESSAGES.band_overlap };
    }
  }
  return null;
}

export const setTowBandsSchema = z
  .object({
    bands: z.array(towBandSchema, { error: PRICE_MESSAGES.invalid }).max(MAX_TOW_BANDS, { error: PRICE_MESSAGES.bands_max }),
  })
  .superRefine((value, ctx) => {
    const issue = towBandsIssue(value.bands);
    if (issue) ctx.addIssue({ code: "custom", message: issue.message, path: ["bands", value.bands.findIndex((b) => b.key === issue.key)] });
  });
export type SetTowBandsInput = z.infer<typeof setTowBandsSchema>;

/** مفتاح شريحة جديدة من نطاقها ومداها: «in_hail:0-10» و«out_hail:50-plus»، وبلاحقة إن تكرر */
export function towBandKey(scope: "inside" | "outside", kmFrom: number, kmTo: number | null, taken: ReadonlySet<string> = new Set()): string {
  const base = `${scope === "inside" ? "in_hail" : "out_hail"}:${kmFrom}-${kmTo ?? "plus"}`;
  if (!taken.has(base)) return base;
  for (let n = 2; n < 100; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  return `${base}-${taken.size + 1}`;
}

/** اسم مقترح للشريحة: «داخل حائل حتى 10 كم»، «خارج حائل من 50 إلى 100 كم»، «خارج حائل فوق 100 كم» */
export function towBandLabel(scope: "inside" | "outside", kmFrom: number, kmTo: number | null, city: string = "حائل"): string {
  const where = `${scope === "inside" ? "داخل" : "خارج"} ${city}`;
  if (kmTo === null) return kmFrom === 0 ? where : `${where} فوق ${kmFrom} كم`;
  return kmFrom === 0 ? `${where} حتى ${kmTo} كم` : `${where} من ${kmFrom} إلى ${kmTo} كم`;
}

export const setWarrantySchema = z.object({
  category_key: z.string({ error: PRICE_MESSAGES.invalid }).trim().min(1, { error: PRICE_MESSAGES.invalid }).max(80, { error: PRICE_MESSAGES.invalid }),
  grade_key: z.string({ error: PRICE_MESSAGES.invalid }).trim().min(1, { error: PRICE_MESSAGES.invalid }).max(20, { error: PRICE_MESSAGES.invalid }),
  /** null = غير محددة («مدة الضمان تتحدد مع تأكيد السعر») */
  months: months.nullable(),
});
export type SetWarrantyInput = z.infer<typeof setWarrantySchema>;

/** أول رسالة خطأ مع اسم حقلها (آخر جزء نصي في المسار)، للعرض بجانب الحقل */
export function firstPriceIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  if (!issue) return { message: PRICE_MESSAGES.invalid, field: null };
  const field = [...issue.path].reverse().find((p): p is string => typeof p === "string") ?? null;
  return { message: issue.message || PRICE_MESSAGES.invalid, field };
}
