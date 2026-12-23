/**
 * مدخلات قسم الشحن في لوحة التحكم (برومت v3.0 §5.5، ومواصفة الشحن 6.1 و6.2 و6.3 و6.6 و6.7 مع الملحقين):
 * تحقق zod في الخادم أولاً (خطة v3.0 §8)، ثم الجلسة والصلاحية، ثم دالة القاعدة التي تتحقق بنفسها.
 * بلا server-only: المتصفح يستعمل الدوال الصافية نفسها (وزن الكرتون، القيمة المصرّح بها، شروط الحفظ).
 * المبالغ بالهللة أعداداً صحيحة، والأوزان بالجرام.
 */
import { z } from "zod";
import { SHIPMENT_STATUSES } from "@/lib/domain/transitions";

export const SHIPPING_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  carrier: "اختر شركة الشحن أو اكتب اسمها",
  tracking: "اكتب رقم التتبع، أو رقم وثيقة النقل لنقل المدن",
  tracking_url: "رابط التتبع غير صحيح: لازم يبدأ بـ https",
  packages: "أضف كرتوناً واحداً على الأقل (حتى 20)",
  weight: "اكتب وزن الكرتون بالكيلو (أرقام فقط)",
  dims: "اكتب الأبعاد الثلاثة بالسنتيمتر، أو اتركها كلها فارغة",
  photos: "الصور الثلاث لكل كرتون إلزامية: القطعة، وداخل الكرتون بحشوه، والكرتون مغلقاً",
  declared: "القيمة المصرّحة بها أكبر من حد مسؤولية الناقل في بطاقته",
  event_time: "اكتب وقت التحديث",
  event_status: "اختر الحالة",
  amount: "اكتب المبلغ بالريال: أرقام فقط، وهللتان على الأكثر",
  qty: "الكمية رقم صحيح أكبر من صفر",
  sku: "اكتب رمز الصنف (حروف وأرقام لاتينية)",
  name: "اكتب الاسم",
  city_id: "رمز المدينة بحروف لاتينية صغيرة وأرقام وشرطة",
  carrier_id: "رمز الناقل بحروف لاتينية صغيرة وأرقام وشرطة",
  time: "اكتب الوقت بصيغة 16:30",
  days: "أيام الشحن أرقام صحيحة، والأقل لا يتجاوز الأكثر",
  note: "الملاحظة حتى 500 حرف",
  return_reason: "اكتب السبب للعميل (3 أحرف على الأقل): يقرؤه في «طلباتي»",
  refund_amount: "اكتب مبلغ الاسترداد بالريال: أكبر من صفر، وهللتان على الأكثر",
  reference: "اكتب رقم العملية للاسترداد بالتحويل",
} as const;

const uuid = z.string().uuid(SHIPPING_MESSAGES.invalid);
const idSlug = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** رمز الطلب TD-… أو معرّفه */
export const orderRefSchema = z
  .string()
  .trim()
  .min(3, SHIPPING_MESSAGES.invalid)
  .max(40, SHIPPING_MESSAGES.invalid);

/* ───────────── الأرقام ───────────── */

/** ريال بأرقام عربية أو لاتينية ← هللات، أو null لفارغ، أو NaN لما لا يُفهم */
export function parseHalalas(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) && input >= 0 ? Math.round(input * 100) : Number.NaN;
  const text = input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s,٬]/g, "")
    .replace(/٫/g, ".");
  if (text === "") return null;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) return Number.NaN;
  const [whole, frac = ""] = text.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** كيلوجرام (أرقام عربية أو لاتينية) ← جرام صحيح، أو null لفارغ، أو NaN */
export function parseGrams(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) && input > 0 ? Math.round(input * 1000) : Number.NaN;
  const text = input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s,]/g, "")
    .replace(/٫/g, ".");
  if (text === "") return null;
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(text)) return Number.NaN;
  const grams = Math.round(Number(text) * 1000);
  return grams > 0 ? grams : Number.NaN;
}

/** سنتيمتر (عشري واحد) أو null */
export function parseCm(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const text = String(input)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s,]/g, "")
    .replace(/٫/g, ".");
  if (text === "") return null;
  if (!/^\d{1,3}(\.\d)?$/.test(text)) return Number.NaN;
  const value = Number(text);
  return value > 0 ? value : Number.NaN;
}

/* ───────────── الشحنة اليدوية ───────────── */

export const packageSchema = z
  .object({
    box_label: z.string().trim().max(40).nullish(),
    length_cm: z.number().positive().max(999).nullish(),
    width_cm: z.number().positive().max(999).nullish(),
    height_cm: z.number().positive().max(999).nullish(),
    weight_g: z.number({ error: SHIPPING_MESSAGES.weight }).int(SHIPPING_MESSAGES.weight).positive(SHIPPING_MESSAGES.weight).max(2_000_000),
    photo_part_media_id: uuid,
    photo_inside_media_id: uuid,
    photo_closed_media_id: uuid,
    /** بنود الطلب (request_item_id) التي في هذا الكرتون؛ فارغ = كل البنود في الكرتون الأول */
  })
  .refine(
    (p) => {
      const given = [p.length_cm, p.width_cm, p.height_cm].filter((v) => v != null).length;
      return given === 0 || given === 3;
    },
    { error: SHIPPING_MESSAGES.dims },
  );
export type PackageInput = z.infer<typeof packageSchema>;

const httpsUrl = z
  .string()
  .trim()
  .max(500, SHIPPING_MESSAGES.tracking_url)
  .refine((v) => /^https:\/\/[^\s]+$/i.test(v), { error: SHIPPING_MESSAGES.tracking_url });

export const createShipmentSchema = z
  .object({
    /** رمز الطلب TD-… */
    order: orderRefSchema,
    kind: z.enum(["customer", "reship"]).default("customer"),
    origin_id: z.string().regex(idSlug).nullish(),
    carrier_id: z.string().regex(idSlug).nullish(),
    carrier_name: z.string().trim().min(2, SHIPPING_MESSAGES.carrier).max(60).nullish(),
    lane: z.enum(["parcel", "freight"]).default("parcel"),
    tracking_number: z.string().trim().max(60).nullish(),
    transport_doc_no: z.string().trim().max(60).nullish(),
    tracking_url: httpsUrl.nullish(),
    freight_office: z.string().trim().max(120).nullish(),
    /** بالهللة */
    declared_value: z.number().int().min(0).max(99_999_999).nullish(),
    expected_at: z.string().datetime({ offset: true }).nullish(),
    packages: z.array(packageSchema).min(1, SHIPPING_MESSAGES.packages).max(20, SHIPPING_MESSAGES.packages),
  })
  .refine((v) => !!v.carrier_id || !!v.carrier_name, { error: SHIPPING_MESSAGES.carrier, path: ["carrier_id"] })
  .refine((v) => !!v.tracking_number || !!v.transport_doc_no, { error: SHIPPING_MESSAGES.tracking, path: ["tracking_number"] });
export type CreateShipmentFormInput = z.infer<typeof createShipmentSchema>;

/** القيمة المصرّحة بها لا تتجاوز حد مسؤولية الناقل (الملحق ب 10.9). حد غير معبّأ = لا قيد */
export function declaredValueIssue(declared: number | null | undefined, liabilityLimit: number | null | undefined): string | null {
  if (declared == null || liabilityLimit == null) return null;
  return declared > liabilityLimit ? SHIPPING_MESSAGES.declared : null;
}

/** هل الكرتون مكتمل الحفظ: وزن والصور الثلاث (الواجهة تمنع قبل أن ترفض القاعدة) */
export function packageComplete(p: {
  weight_g: number | null;
  photo_part_media_id: string | null;
  photo_inside_media_id: string | null;
  photo_closed_media_id: string | null;
}): boolean {
  return !!p.weight_g && p.weight_g > 0 && !!p.photo_part_media_id && !!p.photo_inside_media_id && !!p.photo_closed_media_id;
}

/* ───────────── أحداث الشحنة ───────────── */

export const recordEventSchema = z.object({
  shipment_id: uuid,
  status: z.enum(SHIPMENT_STATUSES, { error: SHIPPING_MESSAGES.event_status }),
  /** وقت الحدث عند الناقل (ISO بمنطقة) */
  at: z.string().datetime({ offset: true, error: SHIPPING_MESSAGES.event_time }),
  location: z.string().trim().max(120).nullish(),
  raw_status: z.string().trim().max(120).nullish(),
  /** تغيير يدوي لحالة نهائية: للقائد وحده */
  force: z.boolean().default(false),
});
export type RecordEventInput = z.infer<typeof recordEventSchema>;

export const shipmentRefSchema = z.object({ shipment_id: uuid });

export const updateShipmentSchema = z.object({
  shipment_id: uuid,
  tracking_number: z.string().trim().max(60).nullish(),
  tracking_url: httpsUrl.nullish().or(z.literal("")),
  expected_at: z.string().datetime({ offset: true }).nullish(),
  freight_office: z.string().trim().max(120).nullish(),
  transport_doc_no: z.string().trim().max(60).nullish(),
});

export const arrivalCheckSchema = z.object({
  order: orderRefSchema,
  cartons_received: z.number().int().min(0).max(100),
  ok: z.boolean(),
  note: z.string().trim().max(500, SHIPPING_MESSAGES.note).nullish(),
});

export const clearAttentionSchema = z.object({ order: orderRefSchema });

/* ───────────── الإرجاع والمطالبة ───────────── */

export const returnProgressSchema = z.object({
  return_id: uuid,
  status: z.enum(["received", "inspected"]).optional(),
  shipping_borne_by: z.enum(["customer", "centre"]).optional(),
  inspection_result: z.enum(["restock", "supplier_claim", "installed_reject", "transit_damaged"]).optional(),
  part_fate: z.string().trim().max(200).nullish(),
});
export type ReturnProgressFormInput = z.infer<typeof returnProgressSchema>;

/** قرار الإرجاع: الرفض والإغلاق بلا استرداد بسبب يقرؤه العميل، والموافقة بملاحظة اختيارية */
export const returnDecideSchema = z
  .object({
    return_id: uuid,
    decision: z.enum(["approved", "rejected", "closed"], { error: SHIPPING_MESSAGES.invalid }),
    note: z.string().trim().max(500, SHIPPING_MESSAGES.note).nullish(),
    shipping_borne_by: z.enum(["customer", "centre"]).nullish(),
  })
  .superRefine((value, ctx) => {
    if (value.decision !== "approved" && (value.note ?? "").length < 3)
      ctx.addIssue({ code: "custom", path: ["note"], message: SHIPPING_MESSAGES.return_reason });
  });
export type ReturnDecideInput = z.infer<typeof returnDecideSchema>;

/** استرداد الإرجاع: المبلغ بالهللة عدداً صحيحاً، والتحويل برقم عمليته */
export const returnRefundSchema = z
  .object({
    return_id: uuid,
    amount: z
      .number({ error: SHIPPING_MESSAGES.refund_amount })
      .int(SHIPPING_MESSAGES.refund_amount)
      .min(1, SHIPPING_MESSAGES.refund_amount)
      .max(99_999_999, SHIPPING_MESSAGES.refund_amount),
    method: z.enum(["cash", "manual_link"], { error: SHIPPING_MESSAGES.invalid }),
    reference: z.string().trim().max(80, SHIPPING_MESSAGES.reference).nullish(),
    shipping_borne_by: z.enum(["customer", "centre"]).nullish(),
  })
  .superRefine((value, ctx) => {
    if (value.method === "manual_link" && !(value.reference ?? "").length)
      ctx.addIssue({ code: "custom", path: ["reference"], message: SHIPPING_MESSAGES.reference });
  });
export type ReturnRefundInput = z.infer<typeof returnRefundSchema>;

export const claimSchema = z.object({
  claim_id: uuid.nullish(),
  shipment_id: uuid.nullish(),
  return_id: uuid.nullish(),
  kind: z.enum(["damage", "loss"]).optional(),
  status: z.enum(["open", "accepted", "partial", "rejected", "closed"]).optional(),
  claimed_amount: z.number().int().min(0).max(99_999_999).nullish(),
  recovered_amount: z.number().int().min(0).max(99_999_999).nullish(),
  /** آخر موعد للمطالبة ISO، يحسبه الخادم من بطاقة الناقل عند الفتح إن لم يُرسل */
  deadline_at: z.string().datetime({ offset: true }).nullish(),
  note: z.string().trim().max(500, SHIPPING_MESSAGES.note).nullish(),
});
export type ClaimInput = z.infer<typeof claimSchema>;

/* ───────────── المخزون ───────────── */

export const receiveInventorySchema = z.object({
  shipment_id: uuid.nullish(),
  lines: z
    .array(
      z.object({
        inventory_id: uuid,
        qty: z.number({ error: SHIPPING_MESSAGES.qty }).int(SHIPPING_MESSAGES.qty).min(1, SHIPPING_MESSAGES.qty).max(100_000),
      }),
    )
    .min(1, SHIPPING_MESSAGES.qty)
    .max(200),
});

export const adjustInventorySchema = z.object({
  inventory_id: uuid,
  qty: z.number({ error: SHIPPING_MESSAGES.qty }).int(SHIPPING_MESSAGES.qty).min(0, SHIPPING_MESSAGES.qty).max(1_000_000),
});

export const inventoryItemSchema = z.object({
  inventory_id: uuid.nullish(),
  sku: z.string().trim().min(1, SHIPPING_MESSAGES.sku).max(40, SHIPPING_MESSAGES.sku).regex(/^[A-Za-z0-9._/-]+$/, SHIPPING_MESSAGES.sku),
  name: z.string().trim().min(2, SHIPPING_MESSAGES.name).max(120, SHIPPING_MESSAGES.name),
  part_key: z.string().trim().max(60).nullish(),
  grade: z.string().trim().max(40).nullish(),
  supplier_code: z.string().trim().max(40).nullish(),
  available: z.boolean().default(true),
  /** بالهللة؛ للقائد وحده، وnull يتركها كما هي */
  cost: z.number().int().min(0).max(99_999_999).nullish(),
});

/* ───────────── المدن والناقلون ───────────── */

export const citySchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, SHIPPING_MESSAGES.city_id),
  name_ar: z.string().trim().min(2, SHIPPING_MESSAGES.name).max(60),
  name_en: z.string().trim().max(60).nullish(),
  region: z.string().trim().max(60).nullish(),
  kind: z.enum(["city", "governorate"]).default("city"),
  is_remote: z.boolean().default(false),
  fee_zone_id: z.string().regex(idSlug).nullish(),
  /** {carrier_id: رمز المدينة عند الناقل} */
  carrier_codes: z.record(z.string().regex(idSlug), z.string().trim().max(40)).default({}),
  /** {origin_id: door|branch|freight_office} */
  delivery_method: z.record(z.string().regex(idSlug), z.enum(["door", "branch", "freight_office"])).default({}),
});
export type CityInput = z.infer<typeof citySchema>;

export const setCityActiveSchema = z.object({ city_id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/), active: z.boolean() });

export const cityLaneSchema = z
  .object({
    city_id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/),
    origin_id: z.string().regex(idSlug),
    ship_days_min: z.number().int().min(0).max(60).nullable(),
    ship_days_max: z.number().int().min(0).max(60).nullable(),
  })
  .refine((v) => v.ship_days_min == null || v.ship_days_max == null || v.ship_days_min <= v.ship_days_max, {
    error: SHIPPING_MESSAGES.days,
    path: ["ship_days_max"],
  });

/** مفاتيح بطاقة الناقل (الملحق ب 6.6): كلها اختيارية وفارغة حتى يعبّيها المالك. المبالغ بالهللة */
export const CARRIER_CARD_FIELDS = [
  { key: "liability_limit", label: "حد المسؤولية", unit: "ريال", kind: "money" },
  { key: "insurance_percent", label: "نسبة التأمين", unit: "%", kind: "number" },
  { key: "claim_days_damage", label: "مهلة مطالبة التلف", unit: "يوم", kind: "int" },
  { key: "claim_days_loss", label: "مهلة مطالبة الفقد", unit: "يوم", kind: "int" },
  { key: "delivery_attempts", label: "عدد محاولات التسليم", unit: "محاولة", kind: "int" },
  { key: "hold_days", label: "مدة الحفظ قبل الإرجاع", unit: "يوم", kind: "int" },
  { key: "return_fee", label: "رسم الإرجاع", unit: "ريال", kind: "money" },
  { key: "max_weight_kg", label: "حد وزن الطرد", unit: "كجم", kind: "number" },
  { key: "max_side_cm", label: "أطول ضلع للطرد", unit: "سم", kind: "number" },
  { key: "rounding_step_kg", label: "خطوة تقريب الوزن", unit: "كجم", kind: "number" },
  { key: "ground_service", label: "الخدمة البرية", unit: "", kind: "flag" },
] as const;
export type CarrierCardKey = (typeof CARRIER_CARD_FIELDS)[number]["key"];

const cardValue = z.union([z.number().min(0).max(99_999_999), z.boolean(), z.null()]);

export const carrierSchema = z.object({
  id: z.string().regex(idSlug, SHIPPING_MESSAGES.carrier_id),
  name: z.string().trim().min(2, SHIPPING_MESSAGES.name).max(60),
  kind: z.enum(["platform", "direct", "freight", "local"]),
  active: z.boolean().default(false),
  volumetric_divisor: z.number().int().positive().max(100_000).nullish(),
  tracking_url_template: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || (/^https:\/\//i.test(v) && v.includes("{tracking}")), { error: "قالب الرابط يبدأ بـ https ويحوي {tracking}" })
    .nullish(),
  card: z.partialRecord(z.enum(CARRIER_CARD_FIELDS.map((f) => f.key) as [CarrierCardKey, ...CarrierCardKey[]]), cardValue).default({}),
});
export type CarrierInput = z.infer<typeof carrierSchema>;

export const carrierPickupSchema = z.object({
  carrier_id: z.string().regex(idSlug),
  origin_id: z.string().regex(idSlug),
  pickup_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, SHIPPING_MESSAGES.time),
  handover: z.enum(["pickup", "dropoff"]),
});

export const deletePickupSchema = z.object({ carrier_id: z.string().regex(idSlug), origin_id: z.string().regex(idSlug) });

export const supplierSchema = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/, SHIPPING_MESSAGES.sku),
  name: z.string().trim().min(2, SHIPPING_MESSAGES.name).max(80),
  return_terms: z.string().trim().max(500).nullish(),
  warranty_terms: z.string().trim().max(500).nullish(),
});

export const originSchema = z.object({
  id: z.string().regex(idSlug),
  name: z.string().trim().min(2).max(60),
  phone: z.string().trim().max(20).nullish(),
  short_address: z.union([z.string().trim().regex(/^[A-Z]{4}[0-9]{4}$/, "العنوان المختصر 4 حروف كبيرة و4 أرقام"), z.literal("")]).nullish(),
});

/** أول رسالة خطأ وحقلها */
export function firstShippingIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  return { message: issue?.message && issue.message !== "Invalid input" ? issue.message : SHIPPING_MESSAGES.invalid, field: issue?.path.length ? issue.path.join(".") : null };
}

/* ───────────── قراءة البطاقة (تُستعمل في المتصفح والخادم) ───────────── */

/** حقول البطاقة كما تُقرأ: غير المعبّأ null */
export interface CarrierCard {
  liability_limit: number | null;
  insurance_percent: number | null;
  claim_days_damage: number | null;
  claim_days_loss: number | null;
  delivery_attempts: number | null;
  hold_days: number | null;
  return_fee: number | null;
  max_weight_kg: number | null;
  max_side_cm: number | null;
  rounding_step_kg: number | null;
  ground_service: boolean | null;
}

export function readCard(card: unknown): CarrierCard {
  const c = (card && typeof card === "object" ? card : {}) as Record<string, unknown>;
  const n = (k: string) => (typeof c[k] === "number" && Number.isFinite(c[k]) ? (c[k] as number) : null);
  return {
    liability_limit: n("liability_limit"),
    insurance_percent: n("insurance_percent"),
    claim_days_damage: n("claim_days_damage"),
    claim_days_loss: n("claim_days_loss"),
    delivery_attempts: n("delivery_attempts"),
    hold_days: n("hold_days"),
    return_fee: n("return_fee"),
    max_weight_kg: n("max_weight_kg"),
    max_side_cm: n("max_side_cm"),
    rounding_step_kg: n("rounding_step_kg"),
    ground_service: typeof c.ground_service === "boolean" ? c.ground_service : null,
  };
}
