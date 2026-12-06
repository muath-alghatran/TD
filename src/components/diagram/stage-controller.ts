/**
 * محرّك مربع الرسم في مخطط السيارة: الكاميرا (viewBox) وما فوق الرسم (البالونات والدبابيس والتسمية)
 * واللمس والماوس. يكتب في DOM مباشرة مع كل إطار حركة، فلا تمر الحركة على حالة React. منقول من
 * سلوك النموذج المرجعي docs/design/v2/vehicle-diagram.html، وحسابه في src/lib/diagram/camera.ts.
 *
 * لا لون يُكتب من هنا: المحرّك يضع المواضع وسمات الحالة (data-lod على الجذر، و data-zoomed
 * و data-drag على مربع الرسم)، والتلوين كله CSS يقرأها.
 */
import {
  CAMERA_MS,
  DOUBLE_TAP_HOME_MS,
  DOUBLE_TAP_MS,
  HOME_VIEW,
  RESET_MS,
  ZOOM_MS,
  ZOOM_STEP,
  clampView,
  doubleTapGoesHome,
  dragView,
  easeInOutCubic,
  isMaxZoom,
  isZoomed,
  labelGoesBelow,
  labelX,
  lodOf,
  mixView,
  pinchView,
  progress,
  toScene,
  toStage,
  translateCss,
  viewBoxAttr,
  viewCenter,
  viewScale,
  wheelFactor,
  zoomAbout,
  type Point,
  type View,
} from "@/lib/diagram/camera";
import type { DiagramScene } from "@/lib/diagram/model";

export interface StageElements {
  /** جذر المخطط: عليه data-lod */
  root: HTMLElement;
  /** مربع الرسم: يستقبل اللمس والماوس */
  stage: HTMLElement;
  /** ما فوق الرسم: البالونات والدبابيس والتسمية */
  over: HTMLElement;
  /** الرسم الحالي. يتبدل عنصره مع تبدل الهيكل */
  svg: () => SVGSVGElement | null;
  zoomIn: HTMLButtonElement;
  zoomOut: HTMLButtonElement;
  reset: HTMLButtonElement;
}

export interface StageHooks {
  /** ضغطة على الرسم عند موضع ببكسل الرسم. ترجع true إذا أصابت دبوس قطعة */
  tapPin: (px: Point, view: View, k: number) => boolean;
  /** نقطة مفتوحة الآن */
  zoneOpen: () => boolean;
  /** false يوقف اللمس والماوس (حين تُعرض الصورة بدل الرسم) */
  enabled: () => boolean;
}

export interface StageController {
  view: () => View;
  /** يجمع عناصر ما فوق الرسم ومواضعها من المشهد ثم يضعها. يُنادى بعد كل تغيير في تلك العناصر */
  sync: (scene: DiagramScene, zoneId: string | null, partKey: string | null) => void;
  /** حركة إلى إطار. مع تقليل الحركة أو مدة 0 تقفز الكاميرا */
  animateTo: (target: View, ms?: number) => void;
  /** يضع الإطار فوراً ويوقف أي حركة */
  jumpTo: (target: View) => void;
  /** تكبير بمعامل f حول مركز الإطار، بحركة قصيرة */
  zoomBy: (f: number) => void;
  destroy: () => void;
}

interface Item {
  el: HTMLElement;
  at: Point;
}

type Gesture =
  | { n: 1; start: Point; view: View; moved: boolean }
  | { n: 2; d0: number; view: View; anchor: Point; moved: true };

function toggleAttr(el: Element, name: string, on: boolean): void {
  if (on) el.setAttribute(name, "1");
  else el.removeAttribute(name);
}

export function createStageController(els: StageElements, hooks: StageHooks): StageController {
  const { root, stage, over, zoomIn, zoomOut, reset } = els;
  let view: View = HOME_VIEW;
  let raf = 0;
  let width = stage.clientWidth;
  let items: Item[] = [];
  let label: Item | null = null;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ————— المواضع والحالة المشتقة من الكاميرا ————— */
  function place(): void {
    const k = viewScale(width, view);
    for (const it of items) it.el.style.transform = translateCss(toStage(it.at, view, k));
    if (label) {
      const [lx, ly] = toStage(label.at, view, k);
      label.el.style.transform = translateCss([labelX(lx, width), ly]);
      toggleAttr(label.el, "data-below", labelGoesBelow(ly));
    }
    root.setAttribute("data-lod", String(lodOf(k)));
    const zoomed = isZoomed(view);
    const max = isMaxZoom(view);
    toggleAttr(stage, "data-zoomed", zoomed);
    // الزر الذي يتعطل أو يختفي وهو يحمل التركيز يسلّمه لجاره، فلا يضيع تركيز لوحة المفاتيح
    const active = document.activeElement;
    if ((active === reset || active === zoomOut) && !zoomed) zoomIn.focus({ preventScroll: true });
    else if (active === zoomIn && max) zoomOut.focus({ preventScroll: true });
    zoomIn.disabled = max;
    zoomOut.disabled = !zoomed;
    reset.hidden = !zoomed;
  }

  function setView(v: View): void {
    view = clampView(v);
    els.svg()?.setAttribute("viewBox", viewBoxAttr(view));
    place();
  }

  function animateTo(target: View, ms: number = CAMERA_MS): void {
    cancelAnimationFrame(raf);
    const to = clampView(target);
    if (reduce.matches || ms === 0) {
      setView(to);
      return;
    }
    const from = view;
    const t0 = performance.now();
    const step = (now: number): void => {
      const u = progress(now, t0, ms);
      setView(mixView(from, to, easeInOutCubic(u)));
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function jumpTo(target: View): void {
    cancelAnimationFrame(raf);
    setView(target);
  }

  function zoomAt(f: number, cx: number, cy: number, smooth: boolean): void {
    const target = zoomAbout(view, f, cx, cy);
    if (smooth) animateTo(target, ZOOM_MS);
    else jumpTo(target);
  }

  function sync(scene: DiagramScene, zoneId: string | null, partKey: string | null): void {
    items = [];
    over.querySelectorAll<HTMLElement>(".bal").forEach((el) => {
      const at = scene.balloons[el.dataset.zone ?? ""];
      if (at) items.push({ el, at });
    });
    over.querySelectorAll<HTMLElement>(".pin").forEach((el) => {
      const at = scene.pins[zoneId + ":" + el.dataset.part];
      if (at) items.push({ el, at });
    });
    const scale = over.querySelector<HTMLElement>(".scale-lb");
    if (scale) items.push({ el: scale, at: scene.scaleLabel });
    const lb = over.querySelector<HTMLElement>(".plabel");
    const at = zoneId && partKey ? scene.pins[zoneId + ":" + partKey] : undefined;
    label = lb && at ? { el: lb, at } : null;
    place();
  }

  /* ————— اللمس والماوس: قرص بإصبعين، سحب بعد التكبير، ضغطة على دبوس، ضغطتان ————— */
  const ptrs = new Map<number, Point>();
  let g: Gesture | null = null;
  let lastTap = 0;

  const pos = (e: PointerEvent | WheelEvent): Point => {
    const r = stage.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const span = (): { d: number; m: Point } => {
    const [a, b] = [...ptrs.values()];
    return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
  };
  function begin(): void {
    if (ptrs.size === 2) {
      const s = span();
      g = { n: 2, d0: s.d, view, anchor: toScene(s.m, view, viewScale(width, view)), moved: true };
    } else if (ptrs.size === 1) {
      const [start] = [...ptrs.values()];
      g = { n: 1, start, view, moved: g ? g.moved : false };
    }
  }

  function tap(p: Point): void {
    const now = Date.now();
    const dbl = now - lastTap < DOUBLE_TAP_MS;
    const k = viewScale(width, view);
    lastTap = now;
    if (hooks.tapPin(p, view, k)) {
      lastTap = 0;
      return;
    }
    if (!dbl) return;
    lastTap = 0;
    if (doubleTapGoesHome(view, hooks.zoneOpen())) animateTo(HOME_VIEW, DOUBLE_TAP_HOME_MS);
    else {
      const c = toScene(p, view, k);
      zoomAt(2, c[0], c[1], true);
    }
  }

  const onDown = (e: PointerEvent): void => {
    if (!hooks.enabled()) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest(".bal")) return;
    ptrs.set(e.pointerId, pos(e));
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      /* المؤشر انتهى قبل الالتقاط */
    }
    cancelAnimationFrame(raf);
    g = null;
    begin();
  };
  const onMove = (e: PointerEvent): void => {
    if (!ptrs.has(e.pointerId) || !g) return;
    ptrs.set(e.pointerId, pos(e));
    if (g.n === 2 && ptrs.size === 2) {
      const s = span();
      setView(pinchView(g.view, g.anchor, g.d0, s.d, s.m, width));
    } else if (g.n === 1) {
      const [p] = [...ptrs.values()];
      const dx = p[0] - g.start[0];
      const dy = p[1] - g.start[1];
      if (Math.abs(dx) + Math.abs(dy) > 6) g.moved = true;
      if (g.moved && isZoomed(view)) {
        stage.setAttribute("data-drag", "1");
        setView(dragView(g.view, dx, dy, width));
      }
    }
  };
  const onEnd = (e: PointerEvent): void => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const wasTap = !!g && !g.moved && e.type === "pointerup";
    ptrs.delete(e.pointerId);
    stage.removeAttribute("data-drag");
    if (ptrs.size) {
      begin();
      return;
    }
    g = null;
    if (wasTap) tap(p);
  };
  const onWheel = (e: WheelEvent): void => {
    if (!hooks.enabled() || (!e.ctrlKey && !e.metaKey)) return;
    e.preventDefault();
    const c = toScene(pos(e), view, viewScale(width, view));
    zoomAt(wheelFactor(e.deltaY), c[0], c[1], false);
  };

  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onEnd);
  stage.addEventListener("pointercancel", onEnd);
  stage.addEventListener("wheel", onWheel, { passive: false });

  const onResize = (): void => {
    width = stage.clientWidth;
    place();
  };
  /*
   * أزرار التكبير يسمعها المحرّك مباشرة لا React: تعطيلها يكتبه المحرّك في DOM مع الكاميرا، و React
   * يحجب ضغطة الزر الذي خاصيته disabled عنده ولو فُعّل في DOM، فزر التصغير (معطّل والرسم كامل) ما كان ليعمل.
   */
  const zoomBy = (f: number): void => {
    const c = viewCenter(view);
    zoomAt(f, c[0], c[1], true);
  };
  const onZoomIn = (): void => zoomBy(ZOOM_STEP);
  const onZoomOut = (): void => zoomBy(1 / ZOOM_STEP);
  const onReset = (): void => animateTo(HOME_VIEW, RESET_MS);
  zoomIn.addEventListener("click", onZoomIn);
  zoomOut.addEventListener("click", onZoomOut);
  reset.addEventListener("click", onReset);

  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onResize);
  if (observer) observer.observe(stage);
  else window.addEventListener("resize", onResize);

  return {
    view: () => view,
    sync,
    animateTo,
    jumpTo,
    zoomBy,
    destroy: () => {
      cancelAnimationFrame(raf);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onEnd);
      stage.removeEventListener("pointercancel", onEnd);
      stage.removeEventListener("wheel", onWheel);
      zoomIn.removeEventListener("click", onZoomIn);
      zoomOut.removeEventListener("click", onZoomOut);
      reset.removeEventListener("click", onReset);
      if (observer) observer.disconnect();
      else window.removeEventListener("resize", onResize);
      stage.removeAttribute("data-zoomed");
      stage.removeAttribute("data-drag");
    },
  };
}
