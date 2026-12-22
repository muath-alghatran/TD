/**
 * القيم الأولى التي تعبّئها supabase/seed.sql فوق جداول src/data — مصدر واحد للبذرة ولتنفيذ الذاكرة
 * (src/lib/db) فيبدأ الاثنان من القيم نفسها:
 *   - الإعدادات الأولى (الخطة §3، والبرومت §5.11)، ومعها trial_mode.
 *   (الصلاحيات وجدول الانتقالات من src/lib/domain/permissions.ts وtransitions.ts مباشرة.)
 *   - المدن الـ11 بأسمائها فقط من src/lib/city-catalog.ts، والمصدران.
 *   - أهلية الشحن الأولى لأنواع القطع من مواصفة الشحن 10.6 والملحقين (لا كرتون افتراضي لأي نوع).
 * لا شيء هنا من docs/data/settings.csv ولا cities_sla.csv ولا inventory_pricing.csv.
 */
import { SITE } from "@/data/site";
import { CITIES } from "@/lib/city-catalog";
import { DEFAULT_PROMISE_SETTINGS } from "@/lib/default-promise-settings";
import type { SettingKey, ShipPolicy } from "@/lib/db/types";

export interface SettingSeed {
  key: SettingKey;
  value: unknown;
  /** يقرؤه الموقع بلا دخول */
  is_public: boolean;
}

/** القيم الأولى للإعدادات — أي إعداد جديد يبدأ بالسلوك الحالي، ويغيّره القائد من اللوحة */
export const INITIAL_SETTINGS: readonly SettingSeed[] = [
  {
    key: "center",
    value: {
      name_ar: SITE.name_ar,
      name_en: SITE.name_en,
      legal_name: SITE.legal_name,
      unified_number: SITE.unified_number,
      city: SITE.city,
      whatsapp: SITE.whatsapp,
      phone_e164: SITE.phone_e164,
      phone_display: SITE.phone_display,
      map_url: SITE.map_url,
      address: SITE.address,
      business_platform_id: SITE.business_platform_id,
      municipal_license: SITE.municipal_license,
      // عنوان المركز للفاتورة فارغ حتى يعبّيه المالك
      invoice_address: null,
    },
    is_public: true,
  },
  {
    key: "hours",
    value: { closed_weekdays: [...SITE.closed_weekdays], periods: SITE.opening_periods.map((p) => ({ ...p })) },
    is_public: true,
  },
  { key: "holidays", value: [], is_public: true },
  { key: "seasons", value: [], is_public: true },
  { key: "slot_capacity", value: {}, is_public: true },
  { key: "outside_hours_offset_hours", value: 2, is_public: true },
  { key: "reply_window_hours", value: SITE.reply_within_hours, is_public: true },
  { key: "payment_window_hours", value: 12, is_public: true },
  { key: "show_prices", value: true, is_public: true },
  { key: "deposit_percent", value: null, is_public: false },
  // مفعّل في التجربة، ومطفأ في الإنتاج
  { key: "city_delivery_enabled", value: true, is_public: true },
  { key: "vin_required_for_delivery", value: true, is_public: true },
  { key: "local_delivery_enabled", value: false, is_public: true },
  { key: "vat", value: { mode: "unregistered", vat_number: null, deregistration_effective_date: null }, is_public: true },
  { key: "free_shipping_threshold", value: null, is_public: true },
  { key: "return_days", value: 7, is_public: true },
  { key: "damage_report_hours", value: 48, is_public: true },
  { key: "volumetric_divisor", value: 5000, is_public: true },
  { key: "weight_rounding_kg", value: 1, is_public: true },
  { key: "max_parcel_kg", value: 30, is_public: true },
  { key: "agent_hours", value: null, is_public: false },
  { key: "agent_reply_hours", value: 2, is_public: false },
  { key: "margin_alert_percent", value: null, is_public: false },
  { key: "quiet_hours", value: { from: "22:00", to: "08:00" }, is_public: false },
  { key: "istimara_retention_days", value: 30, is_public: true },
  { key: "stale_shipment_days", value: 3, is_public: false },
  { key: "late_credit", value: { enabled: false, amount: null }, is_public: false },
  { key: "tow_bands", value: [], is_public: true },
  { key: "cutoff_prep_hours", value: { hail: null, riyadh: null }, is_public: true },
  // إعدادات محرك الوعد (أيام التوريد والتجهيز وحدود الثقة): تطابق نموذجه docs/data/settings.csv
  { key: "promise", value: DEFAULT_PROMISE_SETTINGS, is_public: true },
  // «تجربة» على الفاتورة، وبيئة التجربة
  { key: "trial_mode", value: true, is_public: true },
];

/** المدن بأسمائها فقط: بلا تكاليف ولا مناطق ولا رموز ولا ثقة (مسودات قديمة)، وكلها غير مفعّلة */
const CITY_SLUGS: Readonly<Record<string, string>> = {
  "حائل": "hail",
  "القصيم": "qassim",
  "الجوف": "jouf",
  "تبوك": "tabuk",
  "الرياض": "riyadh",
  "المدينة المنورة": "madinah",
  "جدة": "jeddah",
  "مكة المكرمة": "makkah",
  "الدمام": "dammam",
  "أبها": "abha",
  "جازان": "jazan",
};

export interface CitySeed {
  id: string;
  name_ar: string;
  sort: number;
}

export const CITY_SEEDS: readonly CitySeed[] = CITIES.map((c, i) => {
  const id = CITY_SLUGS[c.n];
  if (!id) throw new Error(`مدينة بلا معرّف: ${c.n}`);
  return { id, name_ar: c.n, sort: i + 1 };
});

export interface OriginSeed {
  id: "hail" | "riyadh";
  name: string;
  city: string;
  sort: number;
}

/** مصدر واحد لكل طلب (القرار 11): مخزون حائل، أو مندوب الرياض */
export const ORIGIN_SEEDS: readonly OriginSeed[] = [
  { id: "hail", name: "مخزون حائل", city: "حائل", sort: 1 },
  { id: "riyadh", name: "مندوب الرياض", city: "الرياض", sort: 2 },
];

export interface PartTypeShippingSeed {
  ship_policy?: ShipPolicy;
  separate_carton?: boolean;
  carrier_approval_required?: boolean;
}

/**
 * أهلية الشحن الأولى (مبدئية حتى يوافق الناقل كتابياً، ويغيّرها القائد):
 *   - centre_only: البطاريات والزيوت وغاز المكيف (حائل فقط، مواصفة الشحن 10.6)، والإيرباق (الملحق أ 10.6).
 *   - ground_only: الدينمو والسلف بخدمة برية (الملحق أ 10.6).
 *   - بموافقة الناقل الكتابية: المساعدات (غاز مضغوط) والكمبروسر (الملحق أ 10.6).
 *   - كرتون مستقل: الهوب ورمان الهوب ودبة الشكمان (الملحق ب 10.14).
 * الكرتون الافتراضي null لكل الأنواع (الملحق أ البند 1)، فالتوصيل يبقى ممنوعاً حتى يعبّيه القائد.
 */
export const PART_TYPE_SHIPPING_DEFAULTS: Readonly<Record<string, PartTypeShippingSeed>> = {
  battery: { ship_policy: "centre_only" },
  engine_oil: { ship_policy: "centre_only" },
  trans_oil: { ship_policy: "centre_only" },
  freon: { ship_policy: "centre_only" },
  airbag: { ship_policy: "centre_only" },
  alternator: { ship_policy: "ground_only" },
  starter: { ship_policy: "ground_only" },
  ac_compressor: { carrier_approval_required: true },
  front_shocks: { carrier_approval_required: true },
  rear_shocks: { carrier_approval_required: true },
  brake_disc: { separate_carton: true },
  wheel_bearing: { separate_carton: true },
  catalytic: { separate_carton: true },
};

/** عدّادات بلا فجوات */
export const COUNTER_SCOPES = ["invoice", "credit_note", "request_code", "document", "return_receipt"] as const;

/** السياسات بحالة «مسودة» وبلا نص: الصفحة الحالية تبقى بعلامتها حتى يكتب المالك النص ويعتمده */
export const POLICY_SEEDS: readonly { slug: string; title: string }[] = [
  { slug: "privacy", title: "سياسة الخصوصية" },
  { slug: "warranty", title: "سياسة الضمان" },
  { slug: "returns", title: "الاسترجاع والاستبدال" },
  { slug: "shipping", title: "سياسة الشحن" },
];
