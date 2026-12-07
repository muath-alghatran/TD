/**
 * كاميرا مخطط السيارة: حساب التكبير والتحريك بدوال صافية (بلا DOM)، منقولة من سلوك النموذج المرجعي
 * docs/design/v2/vehicle-diagram.html. التكبير تغيير في viewBox لا transform، فيبقى الخط حاداً.
 *
 * الإطار [x, y, w, h] بوحدات اللوحة (سم)، ونسبته دائماً نسبة اللوحة. «بكسل الرسم» موضع داخل مربع
 * الرسم على الشاشة، و k عدد البكسلات لكل وحدة لوحة.
 */
import { VB } from "./model";

/** إطار الكاميرا [x, y, w, h] بوحدات اللوحة */
export type View = readonly [x: number, y: number, w: number, h: number];

/** نقطة [x, y]: بوحدات اللوحة أو ببكسل الرسم حسب الدالة */
export type Point = readonly [x: number, y: number];

/** الرسم كاملاً */
export const HOME_VIEW: View = [0, 0, VB.w, VB.h];

/** أضيق إطار: تكبير 6 مرات */
export const MIN_VIEW_W = VB.w / 6;

/** مدة حركة الكاميرا إلى نقطة أو إلى قطعة بعيدة */
export const CAMERA_MS = 520;
/** مدة حركة زرّي التكبير والضغطتين */
export const ZOOM_MS = 280;
/** مدة رجوع الضغطتين إلى الرسم كاملاً */
export const DOUBLE_TAP_HOME_MS = 300;
/** مدة زر «الرسم كامل» */
export const RESET_MS = 420;
/** معامل زرّي التكبير والتصغير */
export const ZOOM_STEP = 1.6;
/** أقصى مسافة بالبكسل بين الضغطة ودبوس القطعة لتُحسب ضغطة عليها */
export const PIN_TAP_RADIUS = 36;
/** أقصى فاصل بين ضغطتين لتُحسبا ضغطتين متتاليتين */
export const DOUBLE_TAP_MS = 320;

const RATIO = VB.h / VB.w;
/** ما يُسمح للإطار أن يتجاوز به حافة اللوحة أفقياً ورأسياً */
const OVER_X = 40;
const OVER_Y = 24;

const between = (lo: number, hi: number, n: number): number => Math.max(lo, Math.min(hi, n));

/** عرض مسموح: بين أضيق إطار وعرض اللوحة */
export function clampWidth(w: number): number {
  return between(MIN_VIEW_W, VB.w, w);
}

/** يضبط الإطار على الحدود: العرض بين الأضيق والكامل، والنسبة نسبة اللوحة، والموضع داخل اللوحة بهامش صغير */
export function clampView(v: View): View {
  const w = clampWidth(v[2]);
  const h = w * RATIO;
  if (w > VB.w - 0.5) return HOME_VIEW;
  return [between(-OVER_X, VB.w + OVER_X - w, v[0]), between(-OVER_Y, VB.h + OVER_Y - h, v[1]), w, h];
}

/** الرسم مكبّر */
export function isZoomed(v: View): boolean {
  return v[2] < VB.w - 0.5;
}

/** وصل أقصى تكبير */
export function isMaxZoom(v: View): boolean {
  return v[2] <= MIN_VIEW_W + 0.5;
}

/** إطار بعد التكبير بمعامل f حول نقطة من اللوحة تبقى مكانها على الشاشة. الناتج يمر على clampView عند تطبيقه */
export function zoomAbout(v: View, f: number, cx: number, cy: number): View {
  const w = clampWidth(v[2] / f);
  const r = w / v[2];
  return [cx - (cx - v[0]) * r, cy - (cy - v[1]) * r, w, w * RATIO];
}

/** مركز الإطار */
export function viewCenter(v: View): Point {
  return [v[0] + v[2] / 2, v[1] + v[3] / 2];
}

/** منحنى الحركة: تسارع ثم تباطؤ تكعيبي */
export function easeInOutCubic(u: number): number {
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/** نسبة ما مضى من الحركة بين 0 و1 */
export function progress(now: number, start: number, duration: number): number {
  return between(0, 1, (now - start) / duration);
}

/** إطار بين إطارين عند النسبة e */
export function mixView(from: View, to: View, e: number): View {
  return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e, from[2] + (to[2] - from[2]) * e, from[3] + (to[3] - from[3]) * e];
}

/** عدد البكسلات لكل وحدة لوحة */
export function viewScale(stageWidth: number, v: View): number {
  return stageWidth / v[2];
}

/** موضع نقطة من اللوحة ببكسل الرسم */
export function toStage(p: Point, v: View, k: number): Point {
  return [(p[0] - v[0]) * k, (p[1] - v[1]) * k];
}

/** نقطة اللوحة تحت موضع ببكسل الرسم */
export function toScene(px: Point, v: View, k: number): Point {
  return [v[0] + px[0] / k, v[1] + px[1] / k];
}

/** مستوى التفصيل: 2 حين تكون وحدة الرسم بكسلاً على الأقل فتظهر التفاصيل الدقيقة، وإلا 1 */
export function lodOf(k: number): 1 | 2 {
  return k >= 1 ? 2 : 1;
}

/** سحب بإصبع بعد التكبير: الإطار الذي بدأ منه السحب مزاحاً بمسافة الإصبع */
export function dragView(start: View, dxPx: number, dyPx: number, stageWidth: number): View {
  const u = start[2] / stageWidth;
  return [start[0] - dxPx * u, start[1] - dyPx * u, start[2], start[3]];
}

/**
 * قرص بإصبعين: نقطة اللوحة التي كانت تحت منتصف الإصبعين عند البداية تبقى تحت منتصفهما.
 * d0 المسافة بين الإصبعين عند البداية و d الآن (بالبكسل)، و mid منتصفهما الآن ببكسل الرسم.
 */
export function pinchView(start: View, anchor: Point, d0: number, d: number, mid: Point, stageWidth: number): View {
  const w = clampWidth((start[2] * d0) / Math.max(8, d));
  return [anchor[0] - (mid[0] * w) / stageWidth, anchor[1] - (mid[1] * w) / stageWidth, w, w * RATIO];
}

/**
 * القطعة البعيدة: إن كان دبوسها خارج الإطار المكبّر أو عند حافته يرجع إطاراً بنفس التكبير مركزه
 * الدبوس، وإلا null. والرسم كاملاً لا يتحرك.
 */
export function viewToReveal(v: View, p: Point): View | null {
  if (!(v[2] < VB.w - 1)) return null;
  const mx = v[2] * 0.14;
  const my = v[3] * 0.16;
  const inside = p[0] >= v[0] + mx && p[0] <= v[0] + v[2] - mx && p[1] >= v[1] + my && p[1] <= v[1] + v[3] - my;
  return inside ? null : [p[0] - v[2] / 2, p[1] - v[3] / 2, v[2], v[3]];
}

/** أقرب دبوس للضغطة ضمن نصف قطر بالبكسل، أو null */
export function nearestPin<K extends string>(pins: readonly (readonly [key: K, at: Point])[], tapPx: Point, v: View, k: number, radius = PIN_TAP_RADIUS): K | null {
  let best: K | null = null;
  let bd = radius;
  for (const [key, at] of pins) {
    const q = toStage(at, v, k);
    const d = Math.hypot(q[0] - tapPx[0], q[1] - tapPx[1]);
    if (d < bd) {
      bd = d;
      best = key;
    }
  }
  return best;
}

/** ضغطتان: ترجعان للرسم كاملاً إن كان مكبّراً كثيراً ولا نقطة مفتوحة، وإلا تكبّران مرتين عند موضع الضغطة */
export function doubleTapGoesHome(v: View, zoneOpen: boolean): boolean {
  return v[2] < VB.w * 0.6 && !zoneOpen;
}

/** معامل تكبير عجلة الماوس مع Ctrl */
export function wheelFactor(deltaY: number): number {
  return Math.exp(-deltaY * 0.0024);
}

/** موضع x لتسمية القطعة: لا تقترب من حافتي الرسم */
export function labelX(x: number, stageWidth: number): number {
  return between(56, stageWidth - 56, x);
}

/** التسمية تنزل تحت الدبوس إذا لم يبق فوقه مكان */
export function labelGoesBelow(y: number): boolean {
  return y < 52;
}

/** نص سمة viewBox: خانتان عشريتان بلا أصفار زائدة */
export function viewBoxAttr(v: View): string {
  return v.map((n) => +n.toFixed(2)).join(" ");
}

/** نص transform لعنصر فوق الرسم عند موضع ببكسل الرسم */
export function translateCss(px: Point): string {
  return "translate(" + px[0].toFixed(1) + "px," + px[1].toFixed(1) + "px)";
}
