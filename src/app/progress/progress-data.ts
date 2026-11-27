/**
 * لوحة المنجز (/progress) — تُحدَّث مع كل تقرير. تظهر في المعاينة فقط (VERCEL_ENV ≠ production)،
 * ومخفية من محركات البحث.
 */

export type StepStatus = "done" | "doing" | "todo";

export interface ProgressStep {
  n: number;
  title: string;
  status: StepStatus;
  /** سطر بما تغيّر */
  summary: string;
  pages: { href: string; label: string }[];
}

export interface OwnerTodo {
  item: string;
  where: string;
  /** وش يصير لين يتوفر */
  meanwhile: string;
}

export const REPORT = {
  number: 3,
  updatedAt: "2026-11-27",
  branch: "feat/v1-launch",
};

export const STEPS: ProgressStep[] = [
  {
    n: 0,
    title: "ملف CLAUDE.md",
    status: "done",
    summary: "استُبدل بالنص الحرفي من المستند، ونسخة المستند في docs/brief-v1.1.md.",
    pages: [],
  },
  {
    n: 1,
    title: "البيانات والعرض التجريبي",
    status: "done",
    summary:
      "أحد عشر ملف بيانات في src/data/ بشكل جداول Supabase والأسعار بالهللة، ودوال قراءة موسومة في src/lib/data/، ومخزن تجريبي في src/lib/demo/ يتزامن بين النوافذ.",
    pages: [{ href: "/progress", label: "لوحة المنجز" }],
  },
  {
    n: 2,
    title: "النطاق الجديد والصفحة الرئيسية",
    status: "done",
    summary:
      "الرئيسية بالترتيب الجديد: الواجهة بألوانها الحقيقية، «زرنا في المركز»، الطلب النشط، «طلباتي»، الخدمات الست، «تخصصاتنا»، الباقة، عروض التصفية، الوعود والأسئلة، ثم بيانات المنشأة والفوتر في كل الصفحات. حُذف كل أثر للترهيم والسمكرة والعفشة والكفرات، والجودتان وكالة ودرجة أولى.",
    pages: [
      { href: "/", label: "الرئيسية" },
      { href: "/support", label: "الدعم" },
      { href: "/privacy", label: "الخصوصية (مسودة)" },
    ],
  },
  {
    n: 3,
    title: "متجر المفاتيح",
    status: "done",
    summary: "باقة «مفتاحين مع البرمجة — 700 ر.س»، والسيارة والنوع وطريقة الاستلام، والدخول بالكود 0000 عند الإرسال، وشاشة «وصل طلبك»، والطلب في «طلباتي» بحالة «تحت المراجعة».",
    pages: [
      { href: "/keys", label: "متجر المفاتيح" },
      { href: "/login", label: "الدخول" },
      { href: "/orders", label: "طلباتي" },
    ],
  },
  {
    n: 4,
    title: "الحجز بالتقويم",
    status: "done",
    summary:
      "تقويم شهري من السبت إلى الجمعة يفتح على اليوم، لثلاثة أشهر، والجمعة والماضي معطّلة، ثم الفترة والوقت كل نصف ساعة حتى 7:30 م، والخدمة والسيارة والملاحظات، وملخص قبل الإرسال (جنب التقويم على الكمبيوتر). الطلب «تحت المراجعة» في المخزن، و‎?service=‎ و‎?package=‎ يختاران مسبقاً.",
    pages: [
      { href: "/booking", label: "الحجز" },
      { href: "/booking?service=battery", label: "الحجز بخدمة مختارة" },
    ],
  },
  {
    n: 5,
    title: "تصفية الكهرباء والكشفية",
    status: "done",
    summary:
      "صفحات العروض الأربعة صارت «تصفية كهرباء» بنفس روابطها: مفتاح الجودة والسعر، والقطع الجديدة بضمانها، وشغل اليد، و«كيف تتم»، و«اطلب العرض» إلى التقويم بالجودة المختارة. والشهادة صارت كشفية بقراءات قبل وبعد موسومة «قيم مثال»، وملف PDF النموذج من جديد.",
    pages: [
      { href: "/packages/accord-2013-2017", label: "عرض تصفية أكورد" },
      { href: "/certificate/sample", label: "نموذج الكشفية" },
    ],
  },
  {
    n: 6,
    title: "الدخول وطلباتي ولوحة التحكم التجريبية",
    status: "doing",
    summary: "الدخول وطلباتي وتتبع الطلب جاهزة. باقي: لوحة التحكم.",
    pages: [
      { href: "/login", label: "الدخول" },
      { href: "/orders", label: "طلباتي" },
      { href: "/admin", label: "لوحة التحكم" },
    ],
  },
  {
    n: 7,
    title: "باقي الصفحات والتجاوب",
    status: "doing",
    summary: "قطع الغيار صارت كهرباء ومكيف فقط بالبحث ورسالة خارج النطاق والطلب في المخزن، والدعم والسياسات المسودة، والرأس العلوي على الكمبيوتر والحاوية 1200. باقي: السطحة وكراجي ورسوماته وعن TD.",
    pages: [
      { href: "/parts", label: "قطع الغيار" },
      { href: "/tow", label: "طلب سطحة" },
      { href: "/garage", label: "كراجي" },
      { href: "/support", label: "الدعم" },
      { href: "/about", label: "عن TD" },
    ],
  },
  { n: 8, title: "الاختبار والتسليم", status: "todo", summary: "", pages: [] },
];

export const OWNER_TODOS: OwnerTodo[] = [
  { item: "العنوان", where: "src/data/site.ts — address", meanwhile: "يُخفى من الفوتر والدعم، ويبقى رابط الخريطة." },
  {
    item: "هل الأسعار شاملة الضريبة؟",
    where: "src/data/site.ts — vat_inclusive",
    meanwhile: "يُعرض السعر بلا ذكر الضريبة، والمبلغ النهائي في رسالة التأكيد.",
  },
  {
    item: "رقم توثيق منصة الأعمال",
    where: "src/data/site.ts — business_platform_id",
    meanwhile: "مكان الشارة محجوز في كتلة بيانات المنشأة ويظهر لما يتوفر الرقم.",
  },
  {
    item: "أسعار عروض تصفية الكهرباء الأربعة بالجودتين",
    where: "src/data/tasfiya-offers.ts — prices",
    meanwhile: "«السعر بعد الفحص»، والمبلغ يثبّته المشرف عند الاعتماد.",
  },
  {
    item: "سعر «توصيل فقط بدون برمجة» ومدة التوصيل",
    where: "src/data/keys.ts — KEY_FULFILLMENT",
    meanwhile: "«يتأكدان في رسالة التأكيد».",
  },
  {
    item: "صور حقيقية لسيارات عروض التصفية",
    where: "public/media/tasfiya/<slug>.webp",
    meanwhile: "رسمة نوع الهيكل بدل الصورة.",
  },
  {
    item: "اعتماد نصوص السياسات (الخصوصية، الاسترجاع، الضمان)",
    where: "/privacy و/returns و/warranty",
    meanwhile: "مسودات عليها «مسودة».",
  },
  {
    item: "أسعار قطع الكهرباء والمكيف بالجودتين",
    where: "src/data/part-categories.ts (جدول أسعار قادم)",
    meanwhile: "«السعر عند التأكيد» في كل القطع.",
  },
  {
    item: "شروط الاسترجاع والاستبدال والعربون واستثناءات الضمان ومدة الاحتفاظ بالبيانات",
    where: "/returns و/warranty و/privacy",
    meanwhile: "مكتوبة «يحددها المالك» داخل المسودات.",
  },
  {
    item: "رخصة البلدية",
    where: "src/data/site.ts — municipal_license",
    meanwhile: "لا تُكتب «مرخصة» في أي مكان.",
  },
];
