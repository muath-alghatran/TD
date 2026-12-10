/**
 * جدول site — بيانات المركز الرسمية والتواصل والدوام وسياسة السطحة (صف واحد).
 * يظهر للعميل من بيانات المنشأة ثلاثة فقط: الاسم التجاري، والرقم الوطني الموحد، والموقع.
 * نوع المنشأة لا يُحفظ ولا يظهر في أي مكان (برومت v2.0، القرار 9).
 * القيمة الناقصة null ومعها TODO_OWNER: الشاشات تُخفي ما يعتمد عليها بدل عرض قيمة مخترعة،
 * وتُجمع كلها في /progress والتقرير النهائي.
 */

export interface OpeningPeriod {
  key: "morning" | "evening";
  name: string;
  /** «09:00» بتوقيت حائل */
  from: string;
  to: string;
}

export interface SiteRow {
  /** الاسم المختصر في الواجهة */
  name_ar: string;
  name_en: string;
  code: string;
  /** الاسم التجاري الرسمي كما في السجل */
  legal_name: string;
  /** الرقم الوطني الموحد للمنشأة */
  unified_number: string;
  city: string;
  /** الجوال وواتساب الأعمال، بصيغة دولية بلا + (متطلب wa.me) */
  whatsapp: string;
  phone_e164: string;
  phone_display: string;
  /** رابط الموقع الحالي على خرائط Google */
  map_url: string;
  /** TODO_OWNER: العنوان الوطني أو وصف الموقع كما يريد المالك كتابته */
  address: string | null;
  /** TODO_OWNER: هل الأسعار المعروضة شاملة ضريبة القيمة المضافة؟ */
  vat_inclusive: boolean | null;
  /** TODO_OWNER: رقم توثيق منصة الأعمال — تظهر الشارة حين يتوفر */
  business_platform_id: string | null;
  /** رقم رخصة البلدية — لا تُكتب «مرخصة» قبل صدورها */
  municipal_license: string | null;
  /** أيام الإغلاق: 5 = الجمعة (ترقيم getDay في JavaScript) */
  closed_weekdays: number[];
  opening_periods: OpeningPeriod[];
  /** وعد الرد على الطلب على واتساب بالساعات كحد أقصى — منه عدّاد «باقي على الرد» */
  reply_within_hours: number;
  /** سياسة السطحة بنصها الموحد — المصدر الوحيد لكل صفحة تذكرها (القرار 8) */
  tow_policy: string;
  /** نطاق السطحة: الأعطال التي نرسل لها سطحة، بالتخصصين — المصدر الوحيد لصفحة السطحة والدعم والأسئلة (v2.1) */
  tow_scope: string;
  /** ما لا نرسل له سطحة — يُكتب بعد النطاق حيث يُذكر كاملاً */
  tow_excludes: string;
}

export const SITE: SiteRow = {
  name_ar: "ترست درايف",
  name_en: "Trust Drive",
  code: "TD",
  legal_name: "مركز ترست درايف لصيانة السيارات",
  unified_number: "7050743280",
  city: "حائل",
  whatsapp: "966590478098",
  phone_e164: "+966590478098",
  phone_display: "059 047 8098",
  map_url: "https://maps.app.goo.gl/trwRFYg6fBAsKvSR9",
  address: null, // TODO_OWNER
  vat_inclusive: null, // TODO_OWNER
  business_platform_id: null, // TODO_OWNER
  municipal_license: null,
  closed_weekdays: [5],
  opening_periods: [
    { key: "morning", name: "الفترة الصباحية", from: "09:00", to: "12:00" },
    { key: "evening", name: "الفترة المسائية", from: "16:00", to: "19:30" },
  ],
  reply_within_hours: 12,
  tow_policy: "نصف قيمة السطحة علينا بعد قبولك عرض السعر، والنصف الثاني يُضاف لفاتورتك",
  tow_scope: "لتعطل التشغيل وأعطال الكهرباء وعضلات السيارة والدركسون",
  tow_excludes: "لا للحوادث",
};
