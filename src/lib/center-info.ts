/**
 * بيانات المركز الثابتة للمكونات — مشتقة من src/data/site.ts (المصدر الوحيد)، فتعديل الجوال
 * أو الخريطة أو الدوام هناك يظهر في الأزرار ورسائل واتساب. الصفحات تقرأ بيانات المنشأة الكاملة
 * عبر getSite() في src/lib/data/.
 *
 * ما لم يُعطَ بعد تُرك فارغاً عمداً، والشاشات تُخفي ما يعتمد عليه بدل عرض بيانات مخترعة.
 */
import type { IconName } from "@/components/ui/Icon";
import { SITE } from "@/data/site";
import { hoursSentence } from "./hours";

/** «من نحن» بلا جملة السطحة — تُلحق بها من سياسة السطحة الموحدة */
const IDENTITY_BASE =
  "ترست درايف (TD) مركز صيانة وقطع غيار في حائل بإدارة سعودية. نؤمن بأن الموثوقية تبدأ من الوضوح والشفافية، لذلك تعرف السعر مفصّلًا قبل أي عمل ولا نبدأ إلا بموافقتك، وتتابع سيارتك خطوة بخطوة بالصور والفيديو من الورشة. وعند شراء قطع الغيار وتركيبها لدينا تحصل على ضمان واحد مكتوب يشمل القطع والتركيب معًا.";

/** وعد السطحة، وبعده السياسة بنصها الموحد من جدول site */
const TOW_OFFER = "إن تعذّر عليك الحضور نرسل لك سطحة.";

export const CENTER = {
  nameAr: SITE.name_ar,
  nameEn: SITE.name_en,
  code: SITE.code,
  city: SITE.city,
  /** الاسم التجاري الرسمي */
  legalName: SITE.legal_name,
  /** عنوان الصفحات ووصفها (meta) */
  tagline: `ميزان وكهرباء سيارات في ${SITE.city}`,
  /** عنوان الواجهة — كما هو */
  headline: "مركز صيانة وقطع غيار في حائل بإدارة سعودية",
  /** السطر تحت عنوان الواجهة */
  specialty: "متخصصون في ميزان وكهرباء السيارات",
  belief: "نؤمن بأن الموثوقية تبدأ من الوضوح والشفافية",
  summary:
    "مركز ترست درايف في حائل متخصص في ميزان وكهرباء السيارات: ميزان أذرعة بالكمبيوتر، وفحص وتبديل عضلات السيارة، وفحص الكهرباء والكمبيوتر، والبطارية والدينمو والسلف، وكهرباء المكيف، وطقم مفاتيح مع البرمجة.",
  /** نص الهوية كما اعتمده صاحب المركز — لا يُعاد صياغته في الشاشات. جملة السطحة من site.tow_policy */
  identity: `${IDENTITY_BASE} و${TOW_OFFER} ${SITE.tow_policy}.`,
  /** «إن تعذّر عليك الحضور نرسل لك سطحة.» — رأس صفحة السطحة */
  towOffer: TOW_OFFER,
  /** سياسة السطحة بنصها الموحد (site.tow_policy) — لا تُكتب في أي شاشة بغير هذا النص */
  towPolicy: SITE.tow_policy,
  /** نطاق السطحة (site.tow_scope): الأعطال التي نرسل لها سطحة — وصف الصفحة وسطر الدعم */
  towScope: SITE.tow_scope,
  whatsappNumber: SITE.whatsapp,
  /** رقم التواصل المباشر — نفس رقم واتساب الأعمال */
  phoneDisplay: SITE.phone_display,
  phoneTel: SITE.phone_e164,
  /** رابط الموقع على خرائط Google — شريط «زرنا في المركز» والهوية والدعم */
  mapUrl: SITE.map_url as string | null,
  /** «كل الأيام عدا الجمعة، 9:00 ص إلى 12:00 م و4:00 م إلى 7:30 م» */
  hours: hoursSentence(SITE) as string | null,
  /** وعد الرد على واتساب بالساعات — عدّاد «باقي على الرد» يعدّ منه */
  replyHours: SITE.reply_within_hours,
} as const;

/** الالتزامات الست — مأخوذة من نص الهوية حرفياً تقريباً (1a «التزاماتنا»)، والسطحة بنص سياستها */
export const COMMITMENTS: { text: string; icon: IconName }[] = [
  { text: "السعر مفصّل قبل أي عمل", icon: "receipt" },
  { text: "لا نبدأ إلا بموافقتك", icon: "check" },
  { text: "صور وفيديو من الورشة أثناء العمل", icon: "camera" },
  { text: "ضمان واحد مكتوب للقطع والتركيب", icon: "scrollText" },
  { text: SITE.tow_policy, icon: "truck" },
  { text: "وعد تسليم محسوب", icon: "clock" },
];

/**
 * محطات الطريق الست في أول الرئيسية — مسار الطلب الجديد (v1.1) بجمل قصيرة لا تكرر
 * «وعودنا على الطريق» ولا الأسئلة. المفاتيح تطابق مراحل الطلب (RequestStage في src/lib/domain/types.ts).
 */
export const JOURNEY_STOPS: { key: string; short: string; promise: string }[] = [
  { key: "requested", short: "الطلب", promise: "ترسل طلبك من الموقع، ويوصلنا «تحت المراجعة»" },
  { key: "confirmed", short: "التأكيد", promise: "نعتمده ونثبّت معك الموعد والمبلغ" },
  { key: "paid", short: "الدفع", promise: "تدفع، ويبدأ تجهيز طلبك" },
  { key: "prep", short: "التجهيز", promise: "نجهّز القطع والفني لموعدك" },
  { key: "handover", short: "التركيب", promise: `التركيب والبرمجة في مركزنا ب${CENTER.city}` },
  { key: "delivered", short: "التسليم", promise: "تستلم سيارتك ومعها الكشفية" },
];

export interface TeamMember {
  role: string;
  name: string;
  /** مسار صورة داخل public/، مثل "/media/team/manager.jpg" */
  photo?: string;
}

/** الفريق السعودي — يظهر القسم حين تُضاف الأسماء */
export const TEAM: TeamMember[] = [];

export interface WorkshopPhoto {
  src: string;
  caption: string;
}

/** ورقة التماس (1c): صور حقيقية من المركز والورشة. تظهر حين تكتمل ثلاث صور على الأقل. */
export const WORKSHOP_PHOTOS: WorkshopPhoto[] = [{ src: "/media/center-facade.jpg", caption: "واجهة المركز" }];

export const FACADE_PHOTO = "/media/center-facade.jpg";

/**
 * نقطة التركيز في صورة الواجهة (object-position): الصورة أفقية، والشاشة الضيقة تقصّ جانبيها،
 * فنُبقي اللوحة «TRUST DRIVE» والدرع والباب المفتوح داخل الإطار. غيّرها إن تغيّرت الصورة.
 */
export const FACADE_FOCUS = "12% 50%";

/** نقطة التركيز لصورة الواجهة في الرئيسية (مرجع الجولة 2): الصورة أقصر، فتُزاح لتبقى اللوحة والباب معاً */
export const FACADE_FOCUS_HOME = "30% 50%";
