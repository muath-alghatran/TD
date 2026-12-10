/**
 * حساب حارس نافذة العرض (docs/brief-v2.1.md §3): دوال صافية تُختبر بلا متصفح.
 *
 * في سفاري من iOS 26، بعد ظهور لوحة المفاتيح ونزولها، قد يبقى visualViewport.offsetTop عالقاً
 * فوق الصفر، فتُرسم عناصر position: fixed مرفوعة عن مكانها بمقداره. الحارس
 * (src/components/shell/ViewportGuard.tsx) يقرأ النافذة المرئية ويكتب الإزاحة رمزاً، والأشرطة
 * الثابتة تنزل بها إلى مكانها. على الجهاز السليم القيمة صفر دائماً.
 */

/** الفرق المقبول عن 1 في scale: بعده تكبير بالإصبعين، والنافذة المرئية مزاحة عمداً */
const SCALE_TOLERANCE = 0.01;
/** أقل من نصف بكسل ضجيج قياس لا إزاحة */
const NOISE_PX = 0.5;

/** خانتان عشريتان: تكفيان لشاشة كثافتها 3 (ثلث بكسل)، ولا تكتبان كسوراً طويلة في الرمز */
function round(px: number): number {
  return Math.round(px * 100) / 100;
}

export interface ViewportShiftInput {
  /** visualViewport.offsetTop */
  offsetTop: number | null | undefined;
  /** visualViewport.scale */
  scale: number | null | undefined;
  /** التركيز في خانة كتابة: لوحة المفاتيح ظاهرة أو تتحرك، وإزاحة النافذة المرئية سليمة */
  editing: boolean;
}

/**
 * القاعدة الافتراضية: حين لا يكون التركيز في خانة كتابة وscale يساوي 1 تقريباً، الإزاحة تساوي
 * offsetTop. في غير ذلك صفر — ومعه كل قراءة ناقصة أو غير رقمية أو سالبة أو دون نصف بكسل.
 */
export function viewportShift({ offsetTop, scale, editing }: ViewportShiftInput): number {
  if (editing) return 0;
  if (typeof scale !== "number" || !Number.isFinite(scale) || Math.abs(scale - 1) > SCALE_TOLERANCE) return 0;
  if (typeof offsetTop !== "number" || !Number.isFinite(offsetTop) || offsetTop < NOISE_PX) return 0;
  return round(offsetTop);
}

export interface VisibleEdgeInput {
  /** visualViewport.offsetTop */
  offsetTop: number | null | undefined;
  /** visualViewport.height */
  height: number | null | undefined;
  /** window.innerHeight */
  innerHeight: number | null | undefined;
}

/**
 * إزاحة تثبّت شريطاً أسفل الشاشة (bottom: 0) على الحافة السفلية للنافذة المرئية:
 * offsetTop + height − innerHeight. سالبة ولوحة المفاتيح ظاهرة (الشريط يطلع فوقها)، وموجبة في
 * الحالة العالقة. لصفحة الفحص /styleguide/viewport فقط.
 */
export function visibleEdgeShift({ offsetTop, height, innerHeight }: VisibleEdgeInput): number {
  if (typeof offsetTop !== "number" || typeof height !== "number" || typeof innerHeight !== "number") return 0;
  const shift = offsetTop + height - innerHeight;
  if (!Number.isFinite(shift) || Math.abs(shift) < NOISE_PX) return 0;
  return round(shift);
}

/** ما يكفي من العنصر للحكم عليه — يطابق عناصر DOM، ويُكتب يدوياً في الاختبار */
export interface FocusTargetLike {
  readonly tagName?: string;
  readonly type?: string;
  readonly isContentEditable?: boolean;
  readonly readOnly?: boolean;
  readonly disabled?: boolean;
}

/** أنواع <input> التي تُظهر لوحة المفاتيح. التاريخ والوقت واللون والملف تفتح منتقياً لا لوحة مفاتيح */
const TEXT_INPUT_TYPES = new Set(["text", "search", "tel", "url", "email", "password", "number"]);

/**
 * هل العنصر خانة كتابة تُظهر لوحة المفاتيح؟ حقل نصي أو textarea أو عنصر contenteditable.
 * الأزرار وخانات الاختيار والراديو والمنزلق والقوائم ليست كذلك، ولا الحقل المعطّل أو المقروء فقط.
 */
export function isTextEntry(target: FocusTargetLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable === true) return true;
  const tag = typeof target.tagName === "string" ? target.tagName.toLowerCase() : "";
  if (tag !== "input" && tag !== "textarea") return false;
  if (target.disabled === true || target.readOnly === true) return false;
  if (tag === "textarea") return true;
  // <input> بلا type حقل نصي
  const type = typeof target.type === "string" ? target.type.toLowerCase() : "";
  return type === "" || TEXT_INPUT_TYPES.has(type);
}
