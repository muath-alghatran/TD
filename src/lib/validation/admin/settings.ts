/**
 * مدخلات الإعدادات (برومت v3.0 §5.11، للقائد وحده): مخطط zod لكل مجموعة، يستعمله الخادم أولاً (خطة §8)
 * ويستعمله المتصفح نفسه لإظهار الخطأ تحت الحقل. المجموعة تحفظ معاً في نداء واحد (صف أو أكثر من
 * settings في جملة upsert واحدة)، فلا يبقى نصفها. المبالغ بالهللة أعداداً صحيحة. بلا server-only.
 */
import { z } from "zod";
import { isValidVatNumber } from "@/lib/domain/vat";
import { MAX_PRICE_HALALAS, parseSarInput } from "./prices";

export const SETTINGS_GROUPS = ["center", "hours", "seasons", "booking", "pricing", "delivery", "vat", "returns", "weight", "agent", "alerts"] as const;
export type SettingsGroup = (typeof SETTINGS_GROUPS)[number];

export const SETTINGS_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  required: "هذا الحقل مطلوب",
  text_max: "النص أطول من المسموح",
  phone_e164: "رقم الجوال بصيغة دولية، مثل +966500000000",
  whatsapp: "رقم واتساب أرقام فقط بمفتاح الدولة، مثل 966500000000",
  unified: "الرقم الوطني الموحد 10 أرقام",
  url: "اكتب رابطاً صحيحاً يبدأ بـhttps",
  time: "اكتب الوقت بصيغة 09:00",
  period_order: "نهاية الفترة بعد بدايتها",
  period_overlap: "الفترتان متداخلتان",
  periods_max: "الفترات أكثر من 4",
  weekday: "يوم الإجازة من 0 إلى 6",
  date: "اكتب التاريخ بصيغة 2027-02-22",
  holiday_name: "اكتب اسم العطلة (حتى 60 حرفاً)",
  holiday_dup: "التاريخ مكرر في العطل",
  holidays_max: "العطل أكثر من 60",
  seasons_max: "المواسم أكثر من 20",
  season_range: "نهاية الموسم لا تسبق بدايته",
  season_overlap: "الموسمان متداخلان",
  season_extra: "الأيام المضافة رقم صحيح من 0 إلى 60",
  season_note: "سطر التنبيه حتى 120 حرفاً",
  capacity: "السعة رقم صحيح من 1 إلى 50، أو فارغة بلا حد",
  offset: "المهلة من 0 إلى 24 ساعة",
  reply_window: "مهلة الرد من 1 إلى 72 ساعة",
  payment_window: "مهلة الدفع من 1 إلى 168 ساعة",
  deposit: "نسبة العربون رقم صحيح من 1 إلى 99، أو فارغة لإخفاء الخيار",
  free_shipping: "حد الشحن المجاني بالريال: أرقام فقط، وهللتان على الأكثر، أو فارغ",
  vat_number: "الرقم الضريبي 15 رقماً يبدأ وينتهي بـ3",
  vat_missing: "المنشأة «مسجّلة»: اكتب الرقم الضريبي",
  vat_registered_no_number: "اكتب الرقم الضريبي أو غيّر الوضع إلى «غير مسجّل»",
  return_days: "مدة الإرجاع من 1 إلى 60 يوماً",
  damage_hours: "مدة بلاغ التلف من 1 إلى 720 ساعة",
  stale_days: "أيام الشحنة بلا حركة من 1 إلى 30",
  late_credit: "اكتب مبلغ تعويض التأخير بالريال، أو أطفئه",
  divisor: "معامل الوزن الحجمي رقم صحيح من 1000 إلى 20000",
  rounding: "خطوة التقريب من 0.1 إلى 10 كجم",
  parcel: "حد الطرد من 1 إلى 200 كجم",
  prep: "مدة التجهيز بالساعات من 0 إلى 24، أو فارغة",
  agent_reply: "مهلة رد المندوب من 1 إلى 24 ساعة",
  margin: "حد تنبيه الهامش من 1 إلى 99، أو فارغ بلا تنبيه",
  retention: "مدة حذف صورة الاستمارة من 1 إلى 365 يوماً",
  quiet_same: "بداية ونهاية ساعات الهدوء لا تتطابقان",
  part_keys: "نوع قطعة غير معروف",
} as const;

const M = SETTINGS_MESSAGES;

/* ───────────── تحويل ما يكتبه القائد ───────────── */

/** أرقام عربية أو فارسية ← لاتينية، وبلا مسافات، والفاصلة العشرية العربية نقطة */
export function toLatinDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s\u200e\u200f]/g, "")
    .replace(/[٫,]/g, ".");
}

/** عدد من نص الحقل: فارغ ← null، وغير الرقم ← NaN (يرفضه المخطط برسالته) */
export function parseNumberInput(input: string): number | null {
  const text = toLatinDigits(input);
  if (text === "") return null;
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : Number.NaN;
}

/** مبلغ بالريال من نص الحقل ← هللات، وفارغ ← null، وغير المفهوم ← NaN */
export function parseSarField(input: string): number | null {
  const parsed = parseSarInput(input);
  if (!parsed.ok) return Number.NaN;
  return parsed.halalas;
}

/** الهللات ← نص الحقل بالريال */
export function sarFieldOf(halalas: number | null | undefined): string {
  if (halalas == null) return "";
  const whole = Math.trunc(halalas / 100);
  const rest = halalas % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, "0")}`;
}

/* ───────────── لبنات ───────────── */

const text = (max: number) => z.string().trim().max(max, M.text_max);
const requiredText = (max: number) => z.string().trim().min(1, M.required).max(max, M.text_max);
const nullableText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .transform((v) => (v === null || v.trim() === "" ? null : v.trim()))
    .pipe(z.string().max(max, M.text_max).nullable());

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, M.time);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, M.date).refine((v) => {
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}, M.date);

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

export const periodSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,24}$/, M.invalid),
  name: requiredText(40),
  from: clock,
  to: clock,
});

export const hoursSchema = z
  .object({
    closed_weekdays: z.array(z.number().int().min(0, M.weekday).max(6, M.weekday)).max(7),
    periods: z.array(periodSchema).max(4, M.periods_max),
  })
  .superRefine((value, ctx) => {
    const sorted = [...value.periods].sort((a, b) => minutes(a.from) - minutes(b.from));
    sorted.forEach((p, i) => {
      if (minutes(p.to) <= minutes(p.from)) ctx.addIssue({ code: "custom", message: M.period_order, path: ["periods", value.periods.indexOf(p), "to"] });
      const next = sorted[i + 1];
      if (next && minutes(next.from) < minutes(p.to)) ctx.addIssue({ code: "custom", message: M.period_overlap, path: ["periods", value.periods.indexOf(next), "from"] });
    });
  })
  .transform((v) => ({ closed_weekdays: [...new Set(v.closed_weekdays)].sort((a, b) => a - b), periods: v.periods }));

const optionalInt = (min: number, max: number, message: string) =>
  z.union([z.number().int().min(min, message).max(max, message), z.null()]);

/* ───────────── مخططات المجموعات ───────────── */

export const centerSchema = z.object({
  name_ar: requiredText(60),
  name_en: requiredText(60),
  legal_name: requiredText(120),
  unified_number: z.string().trim().regex(/^\d{10}$/, M.unified),
  city: requiredText(40),
  whatsapp: z.string().trim().regex(/^\d{10,15}$/, M.whatsapp),
  phone_e164: z.string().trim().regex(/^\+\d{9,15}$/, M.phone_e164),
  phone_display: requiredText(30),
  map_url: z.string().trim().regex(/^https:\/\/\S+$/, M.url).max(300, M.text_max),
  address: nullableText(200),
  invoice_address: nullableText(200),
  business_platform_id: nullableText(60),
  municipal_license: nullableText(60),
});
export type CenterInput = z.infer<typeof centerSchema>;

export const hoursGroupSchema = z
  .object({
    hours: hoursSchema,
    holidays: z.array(z.object({ date: dateKey, name: requiredText(60).max(60, M.holiday_name) })).max(60, M.holidays_max),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.holidays.forEach((h, i) => {
      if (seen.has(h.date)) ctx.addIssue({ code: "custom", message: M.holiday_dup, path: ["holidays", i, "date"] });
      seen.add(h.date);
    });
  })
  .transform((v) => ({ ...v, holidays: [...v.holidays].sort((a, b) => (a.date < b.date ? -1 : 1)) }));

export const seasonSchema = z.object({
  from: dateKey,
  to: dateKey,
  extra_days: z.record(z.string(), z.number().int().min(0, M.season_extra).max(60, M.season_extra)),
  paused_cities: z.array(z.string().min(1)).max(300),
  note: nullableText(120),
  hours: hoursSchema.nullable(),
});

export const seasonsGroupSchema = z
  .object({ seasons: z.array(seasonSchema).max(20, M.seasons_max) })
  .superRefine((v, ctx) => {
    const sorted = v.seasons.map((s, i) => ({ s, i })).sort((a, b) => (a.s.from < b.s.from ? -1 : 1));
    sorted.forEach(({ s, i }, k) => {
      if (s.to < s.from) ctx.addIssue({ code: "custom", message: M.season_range, path: ["seasons", i, "to"] });
      const next = sorted[k + 1];
      if (next && next.s.from <= s.to) ctx.addIssue({ code: "custom", message: M.season_overlap, path: ["seasons", next.i, "from"] });
    });
  })
  .transform((v) => ({
    seasons: [...v.seasons]
      .sort((a, b) => (a.from < b.from ? -1 : 1))
      .map((s) => ({
        from: s.from,
        to: s.to,
        ...(Object.keys(s.extra_days).length > 0 ? { extra_days: Object.fromEntries(Object.entries(s.extra_days).filter(([, d]) => d > 0)) } : {}),
        ...(s.paused_cities.length > 0 ? { paused_cities: [...new Set(s.paused_cities)] } : {}),
        ...(s.note ? { note: s.note } : {}),
        ...(s.hours ? { hours: s.hours } : {}),
      })),
  }));

export const bookingGroupSchema = z.object({
  slot_capacity: z.object({ alignment: optionalInt(1, 50, M.capacity), electrical: optionalInt(1, 50, M.capacity) }),
  outside_hours_offset_hours: z.number().int().min(0, M.offset).max(24, M.offset),
  reply_window_hours: z.number().int().min(1, M.reply_window).max(72, M.reply_window),
  payment_window_hours: z.number().int().min(1, M.payment_window).max(168, M.payment_window),
});

export const pricingGroupSchema = z.object({
  show_prices: z.boolean(),
  deposit_percent: optionalInt(1, 99, M.deposit),
});

export const deliveryGroupSchema = z.object({
  city_delivery_enabled: z.boolean(),
  local_delivery_enabled: z.boolean(),
  vin_required_for_delivery: z.boolean(),
  free_shipping_threshold: z.union([z.number().int().min(0, M.free_shipping).max(MAX_PRICE_HALALAS, M.free_shipping), z.null()]),
  vin_exempt_types: z.array(z.string().regex(/^[a-z0-9_-]{1,60}$/, M.part_keys)).max(500),
});

export const vatGroupSchema = z
  .object({
    mode: z.enum(["registered", "unregistered"]),
    vat_number: nullableText(15),
    deregistration_effective_date: z.union([dateKey, z.null()]),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "registered" && !v.vat_number) ctx.addIssue({ code: "custom", message: M.vat_missing, path: ["vat_number"] });
    else if (v.vat_number && !isValidVatNumber(v.vat_number)) ctx.addIssue({ code: "custom", message: M.vat_number, path: ["vat_number"] });
  });

export const returnsGroupSchema = z
  .object({
    return_days: z.number().int().min(1, M.return_days).max(60, M.return_days),
    damage_report_hours: z.number().int().min(1, M.damage_hours).max(720, M.damage_hours),
    stale_shipment_days: z.number().int().min(1, M.stale_days).max(30, M.stale_days),
    late_credit: z.object({ enabled: z.boolean(), amount: z.union([z.number().int().min(1, M.late_credit).max(MAX_PRICE_HALALAS, M.late_credit), z.null()]) }),
  })
  .superRefine((v, ctx) => {
    if (v.late_credit.enabled && v.late_credit.amount === null) ctx.addIssue({ code: "custom", message: M.late_credit, path: ["late_credit", "amount"] });
  });

const prepHours = z.union([z.number().min(0, M.prep).max(24, M.prep), z.null()]);

export const weightGroupSchema = z.object({
  volumetric_divisor: z.number().int().min(1000, M.divisor).max(20000, M.divisor),
  weight_rounding_kg: z.number().min(0.1, M.rounding).max(10, M.rounding),
  max_parcel_kg: z.number().min(1, M.parcel).max(200, M.parcel),
  cutoff_prep_hours: z.object({ hail: prepHours, riyadh: prepHours }),
});

export const agentGroupSchema = z.object({
  agent_hours: hoursSchema.nullable(),
  agent_reply_hours: z.number().int().min(1, M.agent_reply).max(24, M.agent_reply),
});

export const alertsGroupSchema = z
  .object({
    margin_alert_percent: z.union([z.number().min(1, M.margin).max(99, M.margin), z.null()]),
    quiet_hours: z.object({ from: clock, to: clock }),
    istimara_retention_days: z.number().int().min(1, M.retention).max(365, M.retention),
  })
  .superRefine((v, ctx) => {
    if (v.quiet_hours.from === v.quiet_hours.to) ctx.addIssue({ code: "custom", message: M.quiet_same, path: ["quiet_hours", "to"] });
  });

export const SETTINGS_SCHEMAS = {
  center: centerSchema,
  hours: hoursGroupSchema,
  seasons: seasonsGroupSchema,
  booking: bookingGroupSchema,
  pricing: pricingGroupSchema,
  delivery: deliveryGroupSchema,
  vat: vatGroupSchema,
  returns: returnsGroupSchema,
  weight: weightGroupSchema,
  agent: agentGroupSchema,
  alerts: alertsGroupSchema,
} as const satisfies Record<SettingsGroup, z.ZodType>;

export const saveSettingsSchema = z.object({
  group: z.enum(SETTINGS_GROUPS),
  values: z.unknown(),
});

/** المفتاح الذي فيه الخطأ (آخر نص في المسار) ورسالته، لإظهارها تحت الحقل */
export function settingsIssues(error: z.ZodError): { path: string; message: string }[] {
  return error.issues.map((i) => ({ path: i.path.join("."), message: arabicOr(i.message) }));
}

/** رسائل zod الافتراضية إنجليزية: ما ليس فيه عربي يُستبدل بالرسالة العامة */
function arabicOr(message: string | undefined): string {
  return message && /[\u0600-\u06FF]/.test(message) ? message : M.invalid;
}

/** رسالة أول خطأ */
export function firstSettingsIssue(error: z.ZodError): { message: string; path: string | null } {
  const issue = error.issues[0];
  return issue ? { message: arabicOr(issue.message), path: issue.path.join(".") } : { message: M.invalid, path: null };
}
