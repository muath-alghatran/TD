/**
 * جدول symptoms — «وش تحس في سيارتك؟» (برومت v2.0، القسم 7): شكوى العميل بلهجته، والخدمة
 * الأقرب لها. الصياغة احتمال لا تشخيص («الأقرب كذا، ونأكده بالفحص»)، ولا وعد بسعر ولا بمدة.
 *
 * نصوص مبدئية (12 عرَضاً): تنتظر مراجعة المالك، ومسرودة في docs/report-v2.0.md.
 */
import type { ServiceSpecialty } from "./services";

/** normal = تقدر تكمّل وتحجز · soon = لا تأخّرها · now = لا تمشي فيها */
export type SymptomUrgency = "normal" | "soon" | "now";

export interface SymptomRow {
  id: string;
  /** الشكوى كما يقولها العميل */
  text: string;
  specialty: ServiceSpecialty;
  /** الخدمة المقترحة — من src/data/services.ts */
  service_slug: string;
  urgency: SymptomUrgency;
  /** «الأقرب» بجملة واحدة */
  note: string;
  sort: number;
}

/** عنوانا المجموعتين بترتيب العرض */
export const SYMPTOM_GROUPS: readonly { key: ServiceSpecialty; name: string; sort: number }[] = [
  { key: "alignment", name: "الميزان وعضلات السيارة", sort: 1 },
  { key: "electrical", name: "الكهرباء", sort: 2 },
];

/** سطر الأولوية لكل درجة */
export const SYMPTOM_URGENCY_LINES: Readonly<Record<SymptomUrgency, string>> = {
  normal: "تقدر تكمّل مشاويرك، واحجز فحص على راحتك.",
  soon: "تقدر تمشي فيها بهدوء، ولا تأخّر الفحص.",
  now: "إذا السيارة ما تتحرك لا تحاول فيها، واطلب سطحة.",
};

export const SYMPTOMS: readonly SymptomRow[] = [
  { id: "pulls-side", text: "السيارة تسحب يمين أو يسار", specialty: "alignment", service_slug: "alignment", urgency: "normal", note: "الأقرب إن الميزان يحتاج ضبط، ونأكده بالفحص.", sort: 1 },
  { id: "wheel-off-center", text: "الدركسون مايل والسيارة ماشية سيدة", specialty: "alignment", service_slug: "alignment", urgency: "normal", note: "الأقرب إن زوايا الميزان تغيّرت، ونأكده بالفحص.", sort: 2 },
  { id: "uneven-tyre-wear", text: "الكفرات تاكل من جهة وحدة", specialty: "alignment", service_slug: "alignment", urgency: "soon", note: "الأقرب ميزان مختل أو قطعة مرتخية في عضلات السيارة، ونأكده بالفحص.", sort: 3 },
  { id: "knock-over-bumps", text: "طقطقة من تحت عند المطبات", specialty: "alignment", service_slug: "suspension-check", urgency: "soon", note: "الأقرب مسمار توازن أو جلبة أو جوزة مرتخية، ونأكده بالفحص.", sort: 4 },
  { id: "body-roll", text: "السيارة تتمايل في اللفات", specialty: "alignment", service_slug: "suspension-check", urgency: "soon", note: "الأقرب مساعدات ضعيفة أو جلب عمود التوازن، ونأكده بالفحص.", sort: 5 },
  { id: "steering-heavy-loose", text: "الدركسون ثقيل أو فيه فراغ", specialty: "alignment", service_slug: "suspension-check", urgency: "soon", note: "الأقرب علبة الدركسون أو أذرعته، ونأكده بالفحص.", sort: 6 },

  { id: "hard-start", text: "السيارة ما تشتغل أو تشتغل بصعوبة", specialty: "electrical", service_slug: "electrical-check", urgency: "now", note: "الأقرب بطارية ضعيفة أو سلف، ونأكده بالفحص.", sort: 7 },
  { id: "battery-light", text: "لمبة البطارية ولّعت", specialty: "electrical", service_slug: "alternator-starter", urgency: "soon", note: "الأقرب إن الدينمو ما يشحن أو سيره مرتخي، ونأكده بالفحص.", sort: 8 },
  { id: "engine-light", text: "لمبة المكينة ولّعت", specialty: "electrical", service_slug: "electrical-check", urgency: "soon", note: "الأقرب حساس أو بواجي أو كويل، وقراءة الكمبيوتر تحدده، ونأكده بالفحص.", sort: 9 },
  { id: "dim-lights", text: "الأنوار تضعف أو ترمش", specialty: "electrical", service_slug: "electrical-check", urgency: "soon", note: "الأقرب ضعف شحن من الدينمو أو البطارية، ونأكده بالفحص.", sort: 10 },
  { id: "ac-not-cold", text: "المكيف ما يبرد", specialty: "electrical", service_slug: "ac-electrical", urgency: "normal", note: "الأقرب نقص فريون أو كمبروسر أو مروحة، ونأكده بالفحص.", sort: 11 },
  { id: "key-fails", text: "المفتاح ما يفتح أو ضاع", specialty: "electrical", service_slug: "keys", urgency: "normal", note: "الأقرب بطارية الريموت أو برمجة المفتاح، وإذا ضاع نجهز لك طقم مفاتيح جديد، ونأكده بالفحص.", sort: 12 },
];
