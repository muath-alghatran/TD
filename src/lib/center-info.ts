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

export const CENTER = {
  nameAr: SITE.name_ar,
  nameEn: SITE.name_en,
  code: SITE.code,
  city: SITE.city,
  /** الاسم التجاري الرسمي */
  legalName: SITE.legal_name,
  /** عنوان الصفحات ووصفها (meta) */
  tagline: `كهرباء سيارات ومفاتيح في ${SITE.city}`,
  /** عنوان الواجهة — كما هو */
  headline: "مركز صيانة وقطع غيار في حائل بإدارة سعودية",
  /** السطر تحت عنوان الواجهة */
  specialty: "متخصصون في كهرباء السيارات والمفاتيح",
  belief: "نؤمن بأن الموثوقية تبدأ من الوضوح والشفافية",
  summary:
    "مركز ترست درايف في حائل متخصص في كهرباء السيارات والمفاتيح لكل السيارات: فحص الكهرباء والكمبيوتر، والبطارية، والدينمو والسلف، وكهرباء المكيف، ومفتاحين جديدين مع البرمجة بسعر موحد.",
  /** نص الهوية كما اعتمده صاحب المركز — لا يُعاد صياغته في الشاشات */
  identity:
    "ترست درايف (TD) مركز صيانة وقطع غيار في حائل بإدارة سعودية. نؤمن بأن الموثوقية تبدأ من الوضوح والشفافية، لذلك تعرف السعر مفصّلًا قبل أي عمل ولا نبدأ إلا بموافقتك، وتتابع سيارتك خطوة بخطوة بالصور والفيديو من الورشة. وعند شراء قطع الغيار وتركيبها لدينا تحصل على ضمان واحد مكتوب يشمل القطع والتركيب معًا. وإن تعذّر عليك الحضور نرسل لك سطحة، وتكون مجانية عند موافقتك على السعر.",
  towPromise: "إن تعذّر عليك الحضور نرسل لك سطحة، وتكون مجانية عند موافقتك على السعر.",
  whatsappNumber: SITE.whatsapp,
  /** رقم التواصل المباشر — نفس رقم واتساب الأعمال */
  phoneDisplay: SITE.phone_display,
  phoneTel: SITE.phone_e164,
  /** رابط الموقع على خرائط Google — شريط «زرنا في المركز» والهوية والدعم */
  mapUrl: SITE.map_url as string | null,
  /** «كل الأيام عدا الجمعة، 9:00 ص إلى 12:00 م و4:00 م إلى 7:30 م» */
  hours: hoursSentence(SITE) as string | null,
} as const;

/** الالتزامات الست — مأخوذة من نص الهوية حرفياً تقريباً (1a «التزاماتنا») */
export const COMMITMENTS: { text: string; icon: IconName }[] = [
  { text: "السعر مفصّل قبل أي عمل", icon: "receipt" },
  { text: "لا نبدأ إلا بموافقتك", icon: "check" },
  { text: "صور وفيديو من الورشة أثناء العمل", icon: "camera" },
  { text: "ضمان واحد مكتوب للقطع والتركيب", icon: "scrollText" },
  { text: "سطحة مجانية عند موافقتك على السعر", icon: "truck" },
  { text: "وعد تسليم محسوب", icon: "clock" },
];

/** محطات «كيف نعمل» على الطريق (1b) — والسطحة تحويلة جانبية تُعرض منفصلة */
export const HOW_WE_WORK: { text: string; icon: IconName }[] = [
  { text: "تعرف السعر مفصّلًا قبل أي عمل", icon: "receipt" },
  { text: "لا نبدأ إلا بموافقتك", icon: "check" },
  { text: "تتابع سيارتك خطوة بخطوة بالصور والفيديو من الورشة", icon: "camera" },
  { text: "ضمان واحد مكتوب يشمل القطع والتركيب معًا", icon: "scrollText" },
];

/**
 * محطات الطريق الست في أول الرئيسية — مسار الطلب الجديد (v1.1) بجمل قصيرة لا تكرر
 * «وعودنا على الطريق» ولا الأسئلة. المفاتيح تطابق مراحل الطلب في src/lib/demo/stages.ts.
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

/**
 * أوقات الحجز المقترحة — طلب الحجز يُرسل عبر واتساب ويؤكَّد بشرياً،
 * فهذه اقتراحات للعميل لا مواعيد مؤكدة. عدّلها لتطابق ساعات العمل الفعلية.
 */
export const BOOKING_TIMES = ["09:00", "10:00", "11:00", "12:00", "16:00", "17:00", "18:00", "19:00", "20:00"];
