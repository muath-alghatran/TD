import { describe, expect, it } from "vitest";
import {
  HOME_VIEW,
  MIN_VIEW_W,
  PIN_TAP_RADIUS,
  ZOOM_STEP,
  clampView,
  clampWidth,
  doubleTapGoesHome,
  dragView,
  easeInOutCubic,
  isMaxZoom,
  isZoomed,
  labelGoesBelow,
  labelX,
  lodOf,
  mixView,
  nearestPin,
  pinchView,
  progress,
  toScene,
  toStage,
  translateCss,
  viewBoxAttr,
  viewCenter,
  viewScale,
  viewToReveal,
  wheelFactor,
  zoomAbout,
  type Point,
  type View,
} from "./camera";
import { VB } from "./model";

const RATIO = VB.h / VB.w;

/** خطوة زر التكبير أو التصغير كما يطبّقها محرّك الرسم: حول مركز الإطار ثم الضبط على الحدود */
function step(v: View, f: number): View {
  const c = viewCenter(v);
  return clampView(zoomAbout(v, f, c[0], c[1]));
}

describe("كاميرا المخطط: الرسم كامل والحدود", () => {
  it("الرسم كاملاً هو اللوحة كلها 640×384", () => {
    expect(HOME_VIEW).toEqual([0, 0, 640, 384]);
    expect(viewBoxAttr(HOME_VIEW)).toBe("0 0 640 384");
    expect(isZoomed(HOME_VIEW)).toBe(false);
    expect(isMaxZoom(HOME_VIEW)).toBe(false);
  });

  it("أضيق إطار سدس اللوحة (تكبير 6 مرات)", () => {
    expect(MIN_VIEW_W).toBeCloseTo(640 / 6, 10);
    expect(clampWidth(10)).toBeCloseTo(MIN_VIEW_W, 10);
    expect(clampWidth(9999)).toBe(640);
    expect(clampWidth(300)).toBe(300);
  });

  it("clampView يفرض نسبة اللوحة ويرجع الرسم كاملاً إذا قارب العرض الكامل", () => {
    expect(clampView([50, 50, 640, 10])).toBe(HOME_VIEW);
    expect(clampView([50, 50, 639.6, 384])).toBe(HOME_VIEW);
    const v = clampView([100, 100, 320, 999]);
    expect(v).toEqual([100, 100, 320, 320 * RATIO]);
  });

  it("clampView يبقي الإطار داخل اللوحة بهامش 40 أفقياً و24 رأسياً", () => {
    expect(clampView([-500, -500, 320, 192])).toEqual([-40, -24, 320, 192]);
    expect(clampView([5000, 5000, 320, 192])).toEqual([640 + 40 - 320, 384 + 24 - 192, 320, 192]);
    // أضيق من المسموح: يتسع إلى أضيق إطار
    const tight = clampView([10, 10, 1, 1]);
    expect(tight[2]).toBeCloseTo(MIN_VIEW_W, 10);
    expect(tight[3]).toBeCloseTo(MIN_VIEW_W * RATIO, 10);
  });
});

describe("كاميرا المخطط: زرّا التكبير والتصغير", () => {
  it("أول خطوة تكبير من الرسم كاملاً: 400×240 حول المركز", () => {
    expect(ZOOM_STEP).toBe(1.6);
    const v = step(HOME_VIEW, ZOOM_STEP);
    expect(viewBoxAttr(v)).toBe("120 72 400 240");
    expect(isZoomed(v)).toBe(true);
    expect(viewCenter(v)).toEqual([320, 192]);
  });

  it("أربع خطوات تكبير تصل الحد الأقصى، والخامسة لا تغيّر شيئاً", () => {
    let v = HOME_VIEW;
    const widths: number[] = [];
    for (let i = 0; i < 4; i++) {
      expect(isMaxZoom(v)).toBe(false);
      v = step(v, ZOOM_STEP);
      widths.push(+v[2].toFixed(2));
    }
    expect(widths).toEqual([400, 250, 156.25, 106.67]);
    expect(isMaxZoom(v)).toBe(true);
    expect(step(v, ZOOM_STEP)).toEqual(v);
  });

  it("التصغير يرجع بنفس الخطوات إلى الرسم كاملاً ثم يقف", () => {
    let v = step(step(HOME_VIEW, ZOOM_STEP), ZOOM_STEP);
    v = step(v, 1 / ZOOM_STEP);
    expect(viewBoxAttr(v)).toBe("120 72 400 240");
    v = step(v, 1 / ZOOM_STEP);
    expect(v).toBe(HOME_VIEW);
    expect(step(v, 1 / ZOOM_STEP)).toBe(HOME_VIEW);
  });

  it("zoomAbout يبقي نقطة التكبير مكانها على الشاشة", () => {
    const from: View = [100, 60, 320, 192];
    const at: Point = [180, 150];
    const to = zoomAbout(from, 2, at[0], at[1]);
    expect(to[2]).toBe(160);
    expect(to[3]).toBe(96);
    const width = 800;
    const before = toStage(at, from, viewScale(width, from));
    const after = toStage(at, to, viewScale(width, to));
    expect(after[0]).toBeCloseTo(before[0], 8);
    expect(after[1]).toBeCloseTo(before[1], 8);
  });

  it("عجلة الماوس مع Ctrl: للأعلى تكبير وللأسفل تصغير", () => {
    expect(wheelFactor(0)).toBe(1);
    expect(wheelFactor(-100)).toBeGreaterThan(1);
    expect(wheelFactor(100)).toBeLessThan(1);
    expect(wheelFactor(-100) * wheelFactor(100)).toBeCloseTo(1, 12);
  });
});

describe("كاميرا المخطط: الحركة والتحويل بين اللوحة والشاشة", () => {
  it("منحنى الحركة يبدأ من 0 وينتهي عند 1 ويمر بالنصف", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.25)).toBeLessThan(0.25);
    expect(easeInOutCubic(0.75)).toBeGreaterThan(0.75);
  });

  it("progress محصور بين 0 و1", () => {
    expect(progress(90, 100, 520)).toBe(0);
    expect(progress(360, 100, 520)).toBe(0.5);
    expect(progress(5000, 100, 520)).toBe(1);
  });

  it("mixView بين إطارين", () => {
    const to: View = [100, 50, 320, 192];
    expect(mixView(HOME_VIEW, to, 0)).toEqual(HOME_VIEW);
    expect(mixView(HOME_VIEW, to, 1)).toEqual(to);
    expect(mixView(HOME_VIEW, to, 0.5)).toEqual([50, 25, 480, 288]);
  });

  it("toStage و toScene متعاكستان", () => {
    const v: View = [94.3, 175.9, 183.5, 110.1];
    const k = viewScale(350, v);
    const p: Point = [150, 230];
    const back = toScene(toStage(p, v, k), v, k);
    expect(back[0]).toBeCloseTo(p[0], 9);
    expect(back[1]).toBeCloseTo(p[1], 9);
    expect(toStage([v[0], v[1]], v, k)).toEqual([0, 0]);
  });

  it("مستوى التفصيل 2 حين تكون وحدة الرسم بكسلاً على الأقل", () => {
    // جوال: مربع الرسم 350px والرسم كامل
    expect(lodOf(viewScale(350, HOME_VIEW))).toBe(1);
    expect(lodOf(viewScale(640, HOME_VIEW))).toBe(2);
    expect(lodOf(viewScale(350, [120, 72, 320, 192]))).toBe(2);
  });

  it("السحب بعد التكبير يزيح الإطار بمسافة الإصبع بوحدات اللوحة", () => {
    const start: View = [120, 72, 400, 240];
    expect(dragView(start, 80, -40, 800)).toEqual([80, 92, 400, 240]);
    expect(dragView(start, 0, 0, 800)).toEqual(start);
  });

  it("القرص بإصبعين: فتح الإصبعين للضعف يضيّق الإطار للنصف ونقطة المنتصف تبقى تحتهما", () => {
    const width = 800;
    const mid: Point = [400, 240];
    const anchor = toScene(mid, HOME_VIEW, viewScale(width, HOME_VIEW));
    const v = pinchView(HOME_VIEW, anchor, 100, 200, mid, width);
    expect(v[2]).toBe(320);
    expect(v[3]).toBe(192);
    const at = toStage(anchor, v, viewScale(width, v));
    expect(at[0]).toBeCloseTo(mid[0], 8);
    expect(at[1]).toBeCloseTo(mid[1], 8);
    // إصبعان متلاصقان: المسافة تُحسب 8 على الأقل، والعرض لا يتجاوز اللوحة
    expect(pinchView(HOME_VIEW, anchor, 100, 0, mid, width)[2]).toBe(640);
    // قرص شديد: لا يضيق عن أضيق إطار
    expect(pinchView(HOME_VIEW, anchor, 10, 5000, mid, width)[2]).toBeCloseTo(MIN_VIEW_W, 10);
  });

  it("الضغطتان: ترجعان للرسم كاملاً بعد تكبير كثير وبلا نقطة مفتوحة فقط", () => {
    expect(doubleTapGoesHome([0, 0, 320, 192], false)).toBe(true);
    expect(doubleTapGoesHome([0, 0, 320, 192], true)).toBe(false);
    expect(doubleTapGoesHome([0, 0, 400, 240], false)).toBe(false);
    expect(doubleTapGoesHome(HOME_VIEW, false)).toBe(false);
  });
});

describe("كاميرا المخطط: القطعة البعيدة والدبابيس والتسمية", () => {
  const zoomed: View = [100, 100, 200, 120];

  it("viewToReveal: الدبوس داخل الإطار لا يحرّك الكاميرا", () => {
    expect(viewToReveal(zoomed, [200, 160])).toBeNull();
    // عند حد الهامش بالضبط (14% أفقياً و16% رأسياً) ما زال داخلاً
    expect(viewToReveal(zoomed, [100 + 28, 100 + 19.2])).toBeNull();
  });

  it("viewToReveal: الدبوس خارج الإطار أو عند حافته يتوسط إطاراً بنفس التكبير", () => {
    const far: Point = [500, 250];
    const v = viewToReveal(zoomed, far);
    expect(v).toEqual([400, 190, 200, 120]);
    // الدبوس ظاهر بعدها، حتى بعد الضبط على حدود اللوحة
    const shown = clampView(v as View);
    expect(far[0]).toBeGreaterThanOrEqual(shown[0]);
    expect(far[0]).toBeLessThanOrEqual(shown[0] + shown[2]);
    expect(far[1]).toBeGreaterThanOrEqual(shown[1]);
    expect(far[1]).toBeLessThanOrEqual(shown[1] + shown[3]);
    expect(viewToReveal(zoomed, [100 + 27, 160])).toEqual([27, 100, 200, 120]);
    expect(viewToReveal(zoomed, [200, 100 + 19])).toEqual([100, 59, 200, 120]);
  });

  it("viewToReveal: دبوس عند ركن اللوحة يبقى ظاهراً بعد الضبط على الحدود", () => {
    for (const corner of [
      [2, 2],
      [638, 2],
      [2, 382],
      [638, 382],
    ] as const) {
      const v = viewToReveal(zoomed, corner);
      expect(v).not.toBeNull();
      const shown = clampView(v as View);
      expect(corner[0]).toBeGreaterThanOrEqual(shown[0]);
      expect(corner[0]).toBeLessThanOrEqual(shown[0] + shown[2]);
      expect(corner[1]).toBeGreaterThanOrEqual(shown[1]);
      expect(corner[1]).toBeLessThanOrEqual(shown[1] + shown[3]);
    }
  });

  it("viewToReveal: والرسم كاملاً لا يتحرك", () => {
    expect(viewToReveal(HOME_VIEW, [10, 10])).toBeNull();
    expect(viewToReveal([0, 0, 639.5, 383.7], [10, 10])).toBeNull();
  });

  it("nearestPin: أقرب دبوس ضمن 36px، وخارجها لا شيء", () => {
    const pins = [
      ["a", [150, 150]],
      ["b", [160, 150]],
      ["c", [290, 210]],
    ] as const;
    const k = viewScale(800, zoomed); // 4px لكل وحدة
    expect(PIN_TAP_RADIUS).toBe(36);
    expect(nearestPin(pins, [202, 201], zoomed, k)).toBe("a");
    expect(nearestPin(pins, [236, 199], zoomed, k)).toBe("b");
    expect(nearestPin(pins, [760 - 35, 440], zoomed, k)).toBe("c");
    expect(nearestPin(pins, [760 - 37, 440], zoomed, k)).toBeNull();
    expect(nearestPin(pins, [500, 60], zoomed, k)).toBeNull();
    expect(nearestPin([], [0, 0], zoomed, k)).toBeNull();
    expect(nearestPin(pins, [760 - 37, 440], zoomed, k, 44)).toBe("c");
  });

  it("تسمية القطعة لا تقترب من حافتي الرسم وتنزل تحت الدبوس قرب أعلاه", () => {
    expect(labelX(10, 350)).toBe(56);
    expect(labelX(340, 350)).toBe(294);
    expect(labelX(200, 350)).toBe(200);
    expect(labelGoesBelow(51)).toBe(true);
    expect(labelGoesBelow(52)).toBe(false);
  });

  it("viewBoxAttr: خانتان عشريتان بلا أصفار زائدة", () => {
    expect(viewBoxAttr([94.3, 175.9, 183.5, 110.1])).toBe("94.3 175.9 183.5 110.1");
    expect(viewBoxAttr([80.75, 176.999, 168.3, 100.98])).toBe("80.75 177 168.3 100.98");
    expect(viewBoxAttr([1 / 3, -2 / 3, 640 / 6, 64])).toBe("0.33 -0.67 106.67 64");
    expect(viewBoxAttr([-0.001, 0, 400, 240])).toBe("0 0 400 240");
  });

  it("translateCss: خانة عشرية واحدة بالبكسل", () => {
    expect(translateCss([12.345, 7])).toBe("translate(12.3px,7.0px)");
    expect(translateCss([-3.06, 0.04])).toBe("translate(-3.1px,0.0px)");
  });
});
