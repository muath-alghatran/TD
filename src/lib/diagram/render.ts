/**
 * مولّد رسم مخطط السيارة: نقل أمين لدالة renderCar في النموذج المرجعي
 * (docs/design/v2/vehicle-diagram.html). نفس الحساب والتقريب وترتيب النص، واختبار diagram.test.ts
 * يطابق الناتج مع المرجع حرفاً بحرف، فأي تغيير هنا يُكسره.
 *
 * الدالة صرفة: لا DOM ولا وقت ولا عشوائية، لأن الموقع يصيّر الرسم من الخادم.
 * الوحدة 1 سم، وإحداثيات الهيكل x من مقدمة السيارة و y من الأرض لأعلى، ومقدمة السيارة يسار.
 * كل الهياكل على مقياس واحد داخل viewBox 640×384 وخط الأرض عند y=286.
 */
import type { PartSystemKey } from "@/data/part-systems";
import { blades, PART_ICONS, zig } from "./icons";
import { VB, type BodySpec, type DiagramScene } from "./model";
import { DIAGRAM_ZONES } from "./zones";

type P2 = readonly [number, number];
type P4 = readonly [number, number, number, number];

const r1 = (n: number): number => Math.round(n * 10) / 10;

/** قطع تفاصيلها دقيقة: تختفي كلها في الشاشات الصغيرة قبل التكبير (الصنف m2) */
const M2 = " spark_plugs coil belt_tensioner water_pump stab_link inner_tie_rod ball_joint strut_mount ac_valve cabin_filter fuel_filter fog_lamp bulbs wheel_bearing ";

/** يرجع نص SVG لما بداخل <svg viewBox="0 0 640 384">، وموضع كل بالون ودبوس وإطار تكبير */
export function renderCar(spec: BodySpec): { svg: string; scene: DiagramScene } {
  const B = spec, ox = 320 - B.L / 2, G = VB.G;
  const X = (x: number): number => r1(ox + x), Y = (y: number): number => r1(G - y);
  const T = (d: string): string =>
    d.replace(/([MLCQ])([^MLCQZ]*)/g, (_m: string, c: string, nums: string) => {
      const a = nums.trim().split(/[\s,]+/).filter(Boolean).map(Number);
      let o = c;
      for (let i = 0; i < a.length; i += 2) o += (i ? " " : "") + X(a[i]) + " " + Y(a[i + 1]);
      return o + " ";
    });
  const scene: DiagramScene = { key: B.key, pins: {}, anchors: {}, balloons: {}, frames: {}, car: [X(0), Y(210), X(B.L), Y(0)], scaleLabel: [570, G + 30] };
  const pin = (zone: string, part: string, x: number, y: number): void => { scene.pins[zone + ":" + part] = [X(x), Y(y)]; };
  const S: Record<"ctx" | "mech" | "chas" | "ac" | "elec" | "flow", string[]> = { ctx: [], mech: [], chas: [], ac: [], elec: [], flow: [] };

  const path = (cls: string, d: string, extra?: string): string => '<path class="' + cls + '" d="' + d + '"' + (extra || "") + "/>";
  const circ = (cls: string, x: number, y: number, r: number, extra?: string): string => '<circle class="' + cls + '" cx="' + X(x) + '" cy="' + Y(y) + '" r="' + r1(r) + '"' + (extra || "") + "/>";
  const poly = (cls: string, pts: readonly P2[], extra?: string): string =>
    '<path class="' + cls + '" d="M' + pts.map((p) => X(p[0]) + " " + Y(p[1])).join("L") + 'Z"' + (extra || "") + "/>";
  const cmp = (sys: PartSystemKey, zone: string, part: string, inner: string, extra?: string, cls?: string): string =>
    '<g class="cmp sys-' + sys + (cls ? " " + cls : "") + (part && M2.indexOf(" " + part + " ") >= 0 ? " m2" : "") + '"' + (zone ? ' data-zone="' + zone + '"' : "") + (part ? ' data-part="' + part + '"' : "") + (extra || "") + ">" + inner + "</g>";
  const icon = (sys: PartSystemKey, zone: string, part: string, name: string, cx: number, cy: number, size: number, flip?: boolean): string => {
    const k = r1(size / 64 * 1000) / 1000;
    return cmp(sys, zone, part, PART_ICONS[name], ' transform="translate(' + X(cx) + " " + Y(cy) + ") scale(" + (flip ? -k : k) + " " + k + ') translate(-32 -32)"');
  };
  const along = (a: P4, w0: number, w1: number): P2[] => { // شريط حول محور a=[x0,y0,x1,y1] بعرضين
    const dx = a[2] - a[0], dy = a[3] - a[1], l = Math.sqrt(dx * dx + dy * dy), nx = -dy / l, ny = dx / l;
    return [[a[0] + nx * w0 / 2, a[1] + ny * w0 / 2], [a[2] + nx * w1 / 2, a[3] + ny * w1 / 2], [a[2] - nx * w1 / 2, a[3] - ny * w1 / 2], [a[0] - nx * w0 / 2, a[1] - ny * w0 / 2]];
  };
  const at = (a: P4, t: number): [number, number] => [a[0] + (a[2] - a[0]) * t, a[1] + (a[3] - a[1]) * t];
  const seg = (a: P4, t0: number, t1: number): [number, number, number, number] => { const p = at(a, t0), q = at(a, t1); return [p[0], p[1], q[0], q[1]]; };
  const coil = (a: P4, w: number, n: number): string => { // ياي: الأسلاك الأمامية بخط القطعة والخلفية أخف
    const x0 = X(a[0]), y0 = Y(a[1]), x1 = X(a[2]), y1 = Y(a[3]), dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy), ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
    let f = "", b = "";
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * l, t1 = ((i + 0.5) / n) * l, t2 = ((i + 1) / n) * l;
      const p0 = [x0 + ux * t0 - nx * w / 2, y0 + uy * t0 - ny * w / 2], p1 = [x0 + ux * t1 + nx * w / 2, y0 + uy * t1 + ny * w / 2], p2 = [x0 + ux * t2 - nx * w / 2, y0 + uy * t2 - ny * w / 2];
      f += "M" + r1(p0[0]) + " " + r1(p0[1]) + "L" + r1(p1[0]) + " " + r1(p1[1]);
      b += "M" + r1(p1[0]) + " " + r1(p1[1]) + "L" + r1(p2[0]) + " " + r1(p2[1]);
    }
    return path("d", b) + path("o", f);
  };
  const cross = (a: P4, t: number, w: number): string => { // خط عرضي عند t
    const p = at(a, t), dx = a[2] - a[0], dy = a[3] - a[1], l = Math.sqrt(dx * dx + dy * dy), nx = -dy / l, ny = dx / l;
    return "M" + X(p[0] + nx * w / 2) + " " + Y(p[1] + ny * w / 2) + "L" + X(p[0] - nx * w / 2) + " " + Y(p[1] - ny * w / 2);
  };
  const capsule = (cls: string, x0: number, x1: number, yc: number, h: number, extra?: string): string => { // جسم أسطواني أفقي بطرفين مخروطيين
    const c = Math.min(4, (x1 - x0) / 5);
    return poly(cls, [[x0, yc - h * 0.28], [x0 + c, yc - h / 2], [x1 - c, yc - h / 2], [x1, yc - h * 0.28], [x1, yc + h * 0.28], [x1 - c, yc + h / 2], [x0 + c, yc + h / 2], [x0, yc + h * 0.28]], extra);
  };
  const tube = (d: string, w: number): string => '<path class="tube" d="' + T(d) + '" style="stroke-width:' + w + '"/>' + path("o", T(d));

  /* — الهيكل — */
  const arch = (c: P2): string => {
    const dy = c[1] - B.sill, dx = Math.sqrt(B.archR * B.archR - dy * dy);
    return "L" + X(c[0] + dx) + " " + Y(B.sill) + "A" + B.archR + " " + B.archR + " 0 1 0 " + X(c[0] - dx) + " " + Y(B.sill);
  };
  const outline = T(B.out) + arch(B.ra) + arch(B.fa) + "Z";
  const body = path("b-fill", outline);
  const lip = (c: P2): string => {
    const rr = B.archR + 2.6, a = Math.asin(Math.max(0, c[1] - B.sill - 0.6) / rr), x0 = c[0] - rr * Math.cos(a), x1 = c[0] + rr * Math.cos(a), yy = c[1] - rr * Math.sin(a);
    return '<path class="b-ln b-lip" d="M' + X(x0) + " " + Y(yy) + "A" + rr + " " + rr + " 0 1 1 " + X(x1) + " " + Y(yy) + '"/>';
  };
  const bodyLines = lip(B.fa) + lip(B.ra) + B.glass.map((d) => path("glass", T(d))).join("") +
    B.lines.map((d) => path("b-ln", T(d))).join("") +
    B.thick.map((d) => path("b-th", T(d))).join("") + path("b-ln b-mir", T(B.mirror));

  /* — السياق: المقصورة والأرضية (ليست قطعاً) — */
  S.ctx.push(path("ctx", T(B.floor)), path("ctx", T(B.dash)), path("ctx f", T(B.frame)));
  B.seats.forEach((d) => { S.ctx.push(path("ctx f", T(d))); });
  S.ctx.push('<ellipse class="ctx" cx="' + X(B.wheelS[0]) + '" cy="' + Y(B.wheelS[1]) + '" rx="' + B.wheelS[2] + '" ry="' + B.wheelS[3] + '" transform="rotate(' + B.wheelS[4] + " " + X(B.wheelS[0]) + " " + Y(B.wheelS[1]) + ')"/>');
  S.ctx.push(path("ctx l2", T(B.column)));

  /* — المكينة والقير: سياق محايد (خارج نطاق القطع) — */
  const e = B.eng, s = e.s;
  const EX = (lx: number): number => e.x + lx * s, EY = (ly: number): number => e.y + ly * s;
  const ep = (pts: readonly P2[]): P2[] => pts.map((p): P2 => [EX(p[0]), EY(p[1])]);
  S.ctx.push(
    poly("ctx f", ep([[5, 0], [45, 0], [48, 7], [2, 7]])),
    poly("ctx f", ep([[0, 7], [52, 7], [52, 33], [0, 33]])),
    poly("ctx f", ep([[1.5, 33], [50.5, 33], [50.5, 44], [1.5, 44]])),
    poly("ctx f", ep([[4, 44], [48, 44], [46.5, 51], [5.5, 51]])),
    poly("ctx f", ep([[50.5, 35], [60, 35], [60, 51], [50.5, 51]])),
    circ("ctx l2", EX(62.5), EY(45), 2.6 * s),
    poly("ctx f", ep([[52, 5], [58, 1], [63, 5], [63, 35], [58, 39], [52, 35]])),
    poly("ctx f", ep([[63, 8], [63 + B.gear, 12], [66 + B.gear, 16], [66 + B.gear, 26], [63 + B.gear, 30], [63, 33]])),
  );
  if (B.tcase) {
    const prop = B.prop;
    if (!prop) throw new Error("هيكل " + B.key + ": الحقل tcase يحتاج prop");
    const tx0 = 66 + B.gear;
    S.ctx.push(poly("ctx f", ep([[tx0, 10], [tx0 + 14, 12], [tx0 + 14, 28], [tx0, 30]])));
    S.ctx.push('<path class="tube ctx-tube" d="M' + X(EX(tx0 + 14)) + " " + Y(EY(19)) + "L" + X(prop[0]) + " " + Y(prop[1]) + '" style="stroke-width:5"/>');
  }
  // السير والبكرات (وجه المكينة)
  const pul = { crank: [16, 13, 6.5], tens: [33, 17, 3.2], wp: [35, 33, 4.4], idler: [24, 45, 3], alt: [7, 41, 3.6], comp: [3, 22, 4.6] } as const;
  const order = ["crank", "tens", "wp", "idler", "alt", "comp"] as const;
  const C = order.map((k) => [X(EX(pul[k][0])), Y(EY(pul[k][1])), pul[k][2] * s]);
  const tan: number[][] = [];
  for (let i = 0; i < C.length; i++) {
    const a = C[i], b = C[(i + 1) % C.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy);
    const c = (a[2] - b[2]) / L, q = Math.sqrt(1 - c * c), ux = dx / L, uy = dy / L, lx = -uy, ly = ux;
    const nx = c * ux + q * lx, ny = c * uy + q * ly;
    tan.push([a[0] + a[2] * nx, a[1] + a[2] * ny, b[0] + b[2] * nx, b[1] + b[2] * ny]);
  }
  let bd = "";
  for (let i = 0; i < C.length; i++) {
    const t0 = tan[i], t1 = tan[(i + 1) % C.length], rr = C[(i + 1) % C.length][2];
    bd += (i ? "L" : "M") + r1(t0[0]) + " " + r1(t0[1]) + "L" + r1(t0[2]) + " " + r1(t0[3]) + "A" + r1(rr) + " " + r1(rr) + " 0 0 0 " + r1(t1[0]) + " " + r1(t1[1]);
  }
  S.mech.push(cmp("mechanics", "z5", "drive_belt", path("o l2", bd + "Z") + circ("o t", EX(16), EY(13), 6.5 * s) + circ("d l2", EX(16), EY(13), 2.2 * s) + circ("d l2", EX(24), EY(45), 3 * s)));
  S.mech.push(icon("mechanics", "z5", "water_pump", "water_pump", EX(35), EY(33), 15 * s));
  S.mech.push(cmp("mechanics", "z5", "belt_tensioner", circ("o t", EX(33), EY(17), 3.2 * s) + circ("d l2", EX(33), EY(17), 1.2 * s) + path("o l2", "M" + X(EX(33)) + " " + Y(EY(17)) + "L" + X(EX(40)) + " " + Y(EY(12))) + circ("o l2", EX(40), EY(12), 2.2 * s)));
  pin("z5", "water_pump", EX(35), EY(33)); pin("z5", "belt_tensioner", EX(33), EY(17)); pin("z5", "drive_belt", EX(37.5), EY(25));
  // الدينمو والسلف والكويلات والبواجي
  S.elec.push(icon("electrical", "z1", "alternator", "alternator", EX(7), EY(41), 23 * s));
  S.elec.push(icon("electrical", "z1", "starter", "starter", EX(60), EY(9), 21 * s));
  let coils = "", plugs = "";
  [11, 21, 31, 41].forEach((lx) => {
    coils += poly("o t", ep([[lx - 1.9, 47.5], [lx + 1.9, 47.5], [lx + 1.9, 54.5], [lx - 1.9, 54.5]]));
    plugs += path("o", "M" + X(EX(lx)) + " " + Y(EY(44)) + "L" + X(EX(lx)) + " " + Y(EY(37))) + path("d l2", "M" + X(EX(lx - 1.6)) + " " + Y(EY(40)) + "L" + X(EX(lx + 1.6)) + " " + Y(EY(40)));
  });
  S.elec.push(cmp("electrical", "z1", "coil", coils), cmp("electrical", "z1", "spark_plugs", plugs));
  pin("z1", "alternator", EX(7), EY(41)); pin("z1", "starter", EX(60), EY(9)); pin("z1", "coil", EX(21), EY(53)); pin("z1", "spark_plugs", EX(31), EY(39));
  // كمبروسر المكيف على وجه المكينة
  S.ac.push(cmp("ac", "z4", "ac_compressor", circ("o t", EX(3), EY(22), 7 * s) + circ("o", EX(3), EY(22), 4.6 * s) + circ("d l2", EX(3), EY(22), 1.6 * s)));
  pin("z4", "ac_compressor", EX(3), EY(22));
  // الكراسي
  S.mech.push(icon("mechanics", "z6", "engine_mount", "engine_mount", B.mountE[0], B.mountE[1], 10), icon("mechanics", "z6", "trans_mount", "trans_mount", B.mountT[0], B.mountT[1], 11));
  pin("z6", "engine_mount", B.mountE[0], B.mountE[1]); pin("z6", "trans_mount", B.mountT[0], B.mountT[1]);

  /* — التبريد: اللديتر جانبياً، والمروحة، والقربة، والخراطيش — */
  const R = B.rad, slab = (xo: number, th: number): P2[] => [[R.x + xo, R.y0], [R.x + xo + th, R.y0], [R.x + xo + th + R.tilt, R.y1], [R.x + xo + R.tilt, R.y1]];
  const rm = (R.y0 + R.y1) / 2, rh = R.y1 - R.y0;
  S.ac.push(cmp("ac", "z4", "ac_condenser", poly("o t", slab(0, 2.3))));
  S.mech.push(cmp("mechanics", "z5", "radiator", poly("o t", slab(3.6, 3.6)) +
    poly("o l2", [[R.x + 2.9 + R.tilt, R.y1], [R.x + 8 + R.tilt, R.y1], [R.x + 8 + R.tilt, R.y1 + 3], [R.x + 2.9 + R.tilt, R.y1 + 3]]) +
    poly("o l2", [[R.x + 2.9, R.y0 - 3], [R.x + 8, R.y0 - 3], [R.x + 8, R.y0], [R.x + 2.9, R.y0]])));
  S.mech.push(cmp("mechanics", "z5", "radiator_fan",
    poly("o", [[R.x + 8.2, R.y0 + 4], [R.x + 14, R.y0 + 9], [R.x + 14 + R.tilt, R.y1 - 9], [R.x + 8.2 + R.tilt, R.y1 - 4]]) +
    '<ellipse class="o t" cx="' + X(R.x + 10.8 + R.tilt / 2) + '" cy="' + Y(rm) + '" rx="1.5" ry="' + r1(rh * 0.3) + '"/>' +
    poly("o l2", [[R.x + 12.3 + R.tilt / 2, rm - 3], [R.x + 16.5 + R.tilt / 2, rm - 3], [R.x + 16.5 + R.tilt / 2, rm + 3], [R.x + 12.3 + R.tilt / 2, rm + 3]])));
  S.mech.push(icon("mechanics", "z5", "coolant_tank", "coolant_tank", B.ctank[0], B.ctank[1], B.ctank[2]));
  S.mech.push(cmp("mechanics", "z5", "", tube(B.hoseUp, 3.6) + tube(B.hoseLow, 3.6), "", "m2"));
  pin("z4", "ac_condenser", R.x + 1.2 + R.tilt * 0.75, R.y0 + rh * 0.75); pin("z5", "radiator", R.x + 5.4 + R.tilt * 0.3, R.y0 + rh * 0.3);
  pin("z5", "radiator_fan", R.x + 11 + R.tilt / 2, rm); pin("z5", "coolant_tank", B.ctank[0], B.ctank[1]);

  /* — الكهرباء: البطارية، الفيوزات، الأنوار، الضفيرة — */
  S.elec.push(icon("electrical", "z1", "battery", "battery", B.bat[0], B.bat[1], 34));
  S.elec.push(icon("electrical", "z1", "fuses_relays", "fuses_relays", B.fuse[0], B.fuse[1], B.fuse[2]));
  pin("z1", "battery", B.bat[0], B.bat[1] - 3); pin("z1", "fuses_relays", B.fuse[0], B.fuse[1]);
  S.elec.push(cmp("electrical", "z2", "headlamp", path("o t", T(B.lampF))));
  S.elec.push(cmp("electrical", "z2", "bulbs", circ("o t", B.proj[0], B.proj[1], B.proj[2]) + circ("d l2", B.proj[0], B.proj[1], B.proj[2] * 0.4)));
  S.elec.push(cmp("electrical", "z2", "fog_lamp", circ("o t", B.fog[0], B.fog[1], B.fog[2]) + circ("d l2", B.fog[0], B.fog[1], B.fog[2] * 0.5)));
  S.elec.push(cmp("electrical", "z3", "tail_lamp", path("o t", T(B.lampR))));
  S.elec.push(cmp("electrical", "z3", "bulbs", circ("o t", B.tailC[0], B.tailC[1], 2.2) + circ("o l2", B.tailC[0] + 6, B.tailC[1] - 1.6, 1.6)));
  pin("z2", "headlamp", B.proj[0] + 12, B.proj[1] + 3.4); pin("z2", "bulbs", B.proj[0], B.proj[1]); pin("z2", "fog_lamp", B.fog[0], B.fog[1]);
  pin("z3", "tail_lamp", B.tailC[0] - 9, B.tailC[1] + 2.5); pin("z3", "bulbs", B.tailC[0], B.tailC[1]);
  S.elec.push('<g class="cmp sys-electrical wire">' + B.wires.map((d) => path("route", T(d))).join("") +
    '<rect class="o t l2" x="' + X(B.node[0] - 3) + '" y="' + Y(B.node[1] + 3) + '" width="6" height="6" rx="1.4"/>' +
    "</g>");
  S.flow.push('<g class="flow f-electrical">' + B.wires.map((d) => path("fl", T(d))).join("") + "</g>");

  /* — التكييف: الثلاجة والمروحة والفلتر والبلف واللي — */
  const h = B.hvac, HX = (lx: number): number => h.x + lx * h.s, HY = (ly: number): number => h.y + ly * h.s;
  const hT = (d: string): string => T(d.replace(/([MLC])([^MLCZ]*)/g, (_m: string, c: string, nums: string) => { const a = nums.trim().split(/\s+/).map(Number); let o = c; for (let j = 0; j < a.length; j += 2) o += " " + r1(HX(a[j])) + " " + r1(HY(a[j + 1])); return o + " "; }));
  S.ac.push(cmp("ac", "z4", "", path("o", hT("M 1 0 L 30 0 C 33 0 35 3 34 7 L 31 30 C 30 37 26 41 20 42 L 3 42 C 1 42 0 41 0 39 L 0 2 C 0 1 0.5 0 1 0 Z")) + path("d l2", hT("M 30 36 C 36 38 40 42 42 48"))));
  S.ac.push(cmp("ac", "z4", "ac_evaporator", poly("o t", [[HX(2.5), HY(3)], [HX(8.5), HY(3)], [HX(8.5), HY(31)], [HX(2.5), HY(31)]]) +
    path("d l2", [8, 13, 18, 23, 27].map((ly) => "M" + X(HX(2.5)) + " " + Y(HY(ly)) + "L" + X(HX(8.5)) + " " + Y(HY(ly))).join(""))));
  S.ac.push(cmp("ac", "z4", "ac_blower", circ("o t", HX(20), HY(20), 8.5 * h.s) + circ("o", HX(20), HY(20), 2.8 * h.s) +
    path("d l2", blades(X(HX(20)), Y(HY(20)), 3.6 * h.s, 7.4 * h.s, 10, 0.4))));
  S.ac.push(cmp("ac", "z4", "cabin_filter", poly("o t", [[HX(11), HY(33.5)], [HX(29.5), HY(33.5)], [HX(29.5), HY(38)], [HX(11), HY(38)]]) +
    path("d l2", zig(X(HX(12)), Y(HY(35.75)), X(HX(28.5)), Y(HY(35.75)), 3 * h.s, 9))));
  S.ac.push(cmp("ac", "z4", "ac_valve", poly("o t", [[HX(-3.5), HY(13.5)], [HX(0), HY(13.5)], [HX(0), HY(22.5)], [HX(-3.5), HY(22.5)]])));
  S.ac.push('<g class="cmp sys-ac wire" data-zone="z4">' + path("route", T(B.acHi)) + path("route", T(B.acLiq)) + path("route", T(B.acLo)) + "</g>");
  S.flow.push('<g class="flow f-ac">' + path("fl", T(B.acHi)) + path("fl", T(B.acLiq)) + path("fl", T(B.acLo)) + "</g>");
  pin("z4", "ac_evaporator", HX(5.5), HY(17)); pin("z4", "ac_blower", HX(20), HY(20)); pin("z4", "cabin_filter", HX(22), HY(35.75)); pin("z4", "ac_valve", HX(-1.75), HY(18));

  /* — عضلات السيارة: الأمامية والدركسون — */
  const st = B.strut, tubeA = seg(st, 0, 0.42), sprA = seg(st, 0.47, 0.88);
  S.chas.push(cmp("chassis", "z7", "front_shocks",
    poly("o t", along(seg(st, 0, 0.13), 9, 9)) + poly("o t", along(tubeA, 6.4, 6.4)) + path("o", "M" + X(at(st, 0.42)[0]) + " " + Y(at(st, 0.42)[1]) + "L" + X(at(st, 0.93)[0]) + " " + Y(at(st, 0.93)[1])) +
    path("o", cross(st, 0.45, 16)) + path("o", cross(st, 0.9, 16)) + coil(sprA, 13, 6)));
  S.chas.push(cmp("chassis", "z7", "strut_mount", poly("o t", along(seg(st, 0.92, 1), 16, 11)) + path("o l2", "M" + X(at(st, 1)[0]) + " " + Y(at(st, 1)[1]) + "L" + X(at(st, 1.05)[0]) + " " + Y(at(st, 1.05)[1]))));
  const ar = B.arm;
  S.chas.push(cmp("chassis", "z7", "front_arm", poly("o t", along(ar, 4.4, 6)) + circ("o t", ar[2], ar[3], 3.7) + circ("d l2", ar[2], ar[3], 1.4)));
  S.chas.push(cmp("chassis", "z7", "ball_joint", circ("o t", ar[0], ar[1], 3.5) + path("o", "M" + X(ar[0]) + " " + Y(ar[1] + 3.5) + "L" + X(ar[0]) + " " + Y(ar[1] + 8))));
  const sl = [ar[0] + 8, ar[1] + 1.5, at(st, 0.22)[0] + 3.4, at(st, 0.22)[1]];
  S.chas.push(cmp("chassis", "z7", "stab_link", path("o", "M" + X(sl[0]) + " " + Y(sl[1]) + "L" + X(sl[2]) + " " + Y(sl[3])) + circ("o t", sl[0], sl[1], 1.7) + circ("o t", sl[2], sl[3], 1.7)));
  if (B.uarm) S.chas.push(cmp("chassis", "z7", "", poly("o t", along(B.uarm, 3.6, 5)) + circ("o t", B.uarm[0], B.uarm[1], 3) + circ("o t", B.uarm[2], B.uarm[3], 3.2), "", "m2"));
  const rk = B.rack, tie = [rk[0] - 16, rk[1], B.fa[0] + 9, B.fa[1] + 1];
  const capR = (cls: string, x0: number, x1: number, yc: number, hh: number): string => '<rect class="' + cls + '" x="' + X(x0) + '" y="' + Y(yc + hh / 2) + '" width="' + r1(x1 - x0) + '" height="' + hh + '" rx="' + r1(hh / 2) + '"/>';
  S.chas.push(cmp("chassis", "z7", "steering_rack", capR("o t", rk[0] - 10, rk[0] + 13, rk[1], 5.4) +
    path("o l2", zig(X(rk[0] - 10), Y(rk[1]), X(rk[0] - 16), Y(rk[1]), 4.4, 6)) +
    poly("o l2", [[rk[0] + 5, rk[1] + 2.7], [rk[0] + 6.5, rk[1] + 8.5], [rk[0] + 10, rk[1] + 8.5], [rk[0] + 9.5, rk[1] + 2.7]])));
  S.chas.push(cmp("chassis", "z7", "inner_tie_rod", path("o", "M" + X(tie[0]) + " " + Y(tie[1]) + "L" + X(tie[2]) + " " + Y(tie[3])) + circ("o t", tie[2], tie[3], 1.9)));
  S.chas.push(cmp("chassis", "z7", "", circ("o", B.fa[0], B.fa[1], 5.2) + circ("d l2", B.fa[0], B.fa[1], 2), "", "m2"));
  S.chas.push('<path class="axis" d="M' + X(at(st, 1.12)[0]) + " " + Y(at(st, 1.12)[1]) + "L" + X(at(st, -0.74)[0]) + " " + Y(at(st, -0.74)[1]) + '"/>');
  pin("z7", "front_shocks", at(st, 0.26)[0], at(st, 0.26)[1]); pin("z7", "strut_mount", at(st, 0.96)[0], at(st, 0.96)[1]);
  pin("z7", "front_arm", (ar[0] + ar[2]) / 2 + 3, (ar[1] + ar[3]) / 2); pin("z7", "ball_joint", ar[0], ar[1]);
  pin("z7", "stab_link", (sl[0] + sl[2]) / 2, (sl[1] + sl[3]) / 2); pin("z7", "steering_rack", rk[0] + 2, rk[1]); pin("z7", "inner_tie_rod", (tie[0] + tie[2]) / 2 - 1, (tie[1] + tie[3]) / 2);

  /* — عضلات السيارة: الخلفية — */
  const rs = B.rshock, rsp: P4 = [B.rspring[0], B.rspring[1], B.rspring[0], B.rspring[2]], ra = B.rarm;
  S.chas.push(cmp("chassis", "z8", "rear_shocks", poly("o t", along(seg(rs, 0, 0.5), 5.2, 5.2)) + poly("o", along(seg(rs, 0.5, 0.8), 6.6, 6.6)) +
    path("o", "M" + X(at(rs, 0.8)[0]) + " " + Y(at(rs, 0.8)[1]) + "L" + X(rs[2]) + " " + Y(rs[3])) + circ("o t", rs[0], rs[1], 2.2) + circ("o t", rs[2], rs[3], 2.2)));
  S.chas.push(cmp("chassis", "z8", "", coil(rsp, 12, 5) + path("o", cross(rsp, 0, 15)) + path("o", cross(rsp, 1, 15))));
  S.chas.push(cmp("chassis", "z8", "rear_arm", poly("o t", along(ra, 4.6, 4.6)) + circ("o t", ra[0], ra[1], 3.4) + circ("o t", ra[2], ra[3], 3.2) + circ("d l2", ra[0], ra[1], 1.3)));
  S.chas.push(cmp("chassis", "z8", "wheel_bearing", circ("o t", B.ra[0], B.ra[1], 6.2) + circ("o", B.ra[0], B.ra[1], 2.8)));
  if (B.axle) S.ctx.push(circ("ctx", B.ra[0], B.ra[1], 11.5));
  pin("z8", "rear_shocks", at(rs, 0.4)[0], at(rs, 0.4)[1]); pin("z8", "rear_arm", (ra[0] + ra[2]) / 2, (ra[1] + ra[3]) / 2); pin("z8", "wheel_bearing", B.ra[0], B.ra[1]);

  /* — الفرامل — */
  const pol = (c: P2, r: number, a: number): [number, number] => { const t = a * Math.PI / 180; return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]; };
  const caliper = (c: P2, r0: number, r1_: number, a0: number, a1: number): string => {
    const p = pol(c, r1_, a0), q = pol(c, r1_, a1), u = pol(c, r0, a1), v = pol(c, r0, a0);
    return "M" + X(p[0]) + " " + Y(p[1]) + "A" + r1_ + " " + r1_ + " 0 0 0 " + X(q[0]) + " " + Y(q[1]) + "L" + X(u[0]) + " " + Y(u[1]) + "A" + r0 + " " + r0 + " 0 0 1 " + X(v[0]) + " " + Y(v[1]) + "Z";
  };
  const brake = (c: P2, rd: number, padPart: string, front: boolean): void => {
    const a0 = front ? 14 : 110, a1 = front ? 76 : 172;
    S.mech.push(cmp("mechanics", "z9", "brake_disc", circ("o", c[0], c[1], rd) + circ("d l2", c[0], c[1], rd - 2.6) + circ("o l2", c[0], c[1], rd * 0.5)));
    S.mech.push(cmp("mechanics", "z9", padPart, path("o t", caliper(c, r1(rd * 0.58), r1(rd + 2.2), a0, a1)) + path("d l2", caliper(c, r1(rd * 0.7), r1(rd - 0.6), a0 + 10, a1 - 10))));
    const m = pol(c, rd * 0.86, (a0 + a1) / 2);
    pin("z9", padPart, m[0], m[1]);
  };
  brake(B.fa, B.disc, "front_pads", true); brake(B.ra, B.discR, "rear_pads", false);
  pin("z9", "brake_disc", B.ra[0] + B.discR * 0.6, B.ra[1] - B.discR * 0.6);
  const bo = B.booster;
  S.mech.push(cmp("mechanics", "z9", "brake_misc",
    path("o t", "M" + X(bo[0] + 7) + " " + Y(bo[1] - 10) + "C" + X(bo[0] - 4) + " " + Y(bo[1] - 10) + " " + X(bo[0] - 4) + " " + Y(bo[1] + 10) + " " + X(bo[0] + 7) + " " + Y(bo[1] + 10) + "Z") +
    poly("o t", [[bo[0] - 15, bo[1] + 1], [bo[0] - 1.5, bo[1] + 1], [bo[0] - 1.5, bo[1] + 5.4], [bo[0] - 15, bo[1] + 5.4]]) +
    poly("o l2", [[bo[0] - 13, bo[1] + 5.4], [bo[0] - 5, bo[1] + 5.4], [bo[0] - 5, bo[1] + 9.6], [bo[0] - 13, bo[1] + 9.6]])));
  S.mech.push('<g class="cmp sys-mechanics wire m2" data-zone="z9">' + B.blines.map((d) => path("route thin", T(d))).join("") + "</g>");
  pin("z9", "brake_misc", bo[0] - 8, bo[1] + 3.2);

  /* — الوقود والعادم — */
  const x_ = B.exh;
  S.mech.push(cmp("mechanics", "z10", "", path("o t", T(B.tank)) + tube(B.neck, 3.6) + path("route thin l2", T(B.fline))));
  S.mech.push(icon("mechanics", "z10", "fuel_pump", "fuel_pump", B.pump[0], B.pump[1], B.pump[2]));
  S.mech.push(cmp("mechanics", "z10", "fuel_filter", capsule("o t", B.filter[0] - 6, B.filter[0] + 6, B.filter[1], 5.6)));
  S.mech.push(cmp("mechanics", "z10", "catalytic", capsule("o t", x_.cat[0], x_.cat[1], x_.cat[2], x_.cat[3]) +
    path("d l2", [0.3, 0.42, 0.54, 0.66].map((t) => { const xx = x_.cat[0] + (x_.cat[1] - x_.cat[0]) * t; return "M" + X(xx) + " " + Y(x_.cat[2] - x_.cat[3] / 2) + "L" + X(xx) + " " + Y(x_.cat[2] + x_.cat[3] / 2); }).join(""))));
  S.mech.push(cmp("mechanics", "z10", "exhaust", tube(x_.down, 4.6) + tube(x_.p1, 4.6) + tube(x_.p2, 4.6) + tube(x_.tail, 4.6) +
    capsule("o t", x_.res[0], x_.res[1], x_.res[2], x_.res[3]) +
    '<rect class="o t" x="' + X(x_.muf[0]) + '" y="' + Y(x_.muf[2] + x_.muf[3] / 2) + '" width="' + (x_.muf[1] - x_.muf[0]) + '" height="' + x_.muf[3] + '" rx="' + r1(x_.muf[3] * 0.42) + '"/>' +
    path("d l2", "M" + X(x_.muf[0] + 9) + " " + Y(x_.muf[2] - x_.muf[3] / 2) + "L" + X(x_.muf[0] + 9) + " " + Y(x_.muf[2] + x_.muf[3] / 2) + "M" + X(x_.muf[1] - 9) + " " + Y(x_.muf[2] - x_.muf[3] / 2) + "L" + X(x_.muf[1] - 9) + " " + Y(x_.muf[2] + x_.muf[3] / 2))));
  S.flow.push('<g class="flow f-mechanics">' + [x_.down, x_.p1, x_.p2, x_.tail].map((d) => path("fl", T(d))).join("") + path("fl", T(B.fline)) + "</g>");
  pin("z10", "fuel_pump", B.pump[0], B.pump[1]); pin("z10", "fuel_filter", B.filter[0], B.filter[1]);
  pin("z10", "catalytic", (x_.cat[0] + x_.cat[1]) / 2, x_.cat[2]); pin("z10", "exhaust", (x_.muf[0] + x_.muf[1]) / 2, x_.muf[2]);

  /* — الكفرات — */
  const wheel = (c: P2): string => {
    let sp = "", sp2 = "";
    const n = 5;
    for (let k = 0; k < n; k++) {
      const a = -90 + k * 72, p0 = pol(c, 4.6, a - 16), p1 = pol(c, B.rim - 1.4, a - 5), q0 = pol(c, 4.6, a + 16), q1 = pol(c, B.rim - 1.4, a + 5);
      sp += "M" + X(p0[0]) + " " + Y(p0[1]) + "L" + X(p1[0]) + " " + Y(p1[1]);
      sp2 += "M" + X(q0[0]) + " " + Y(q0[1]) + "L" + X(q1[0]) + " " + Y(q1[1]);
    }
    return '<g class="wheel">' + circ("tire", c[0], c[1], B.R) + circ("tire-in", c[0], c[1], B.rim + 1.1) + circ("rim", c[0], c[1], B.rim) +
      path("rim", sp) + path("rim l2", sp2) + circ("rim", c[0], c[1], 3.4) + "</g>";
  };

  /* — نقاط الدليل (البالونات) وخطوطها — */
  DIAGRAM_ZONES.forEach((z) => { const a = B.anchors[z.id]; scene.anchors[z.id] = [X(a[0]), Y(a[1])]; });
  (["top", "bottom"] as const).forEach((row) => {
    const zs = DIAGRAM_ZONES.filter((z) => z.row === row).sort((p, q) => scene.anchors[p.id][0] - scene.anchors[q.id][0]);
    const gap = 82, bl = zs.map((z, k) => ({ v: scene.anchors[z.id][0] - k * gap, n: 1 }));
    let k: number;
    for (k = 1; k < bl.length; k++) { // تجميع المتقاربة حول متوسط مواضعها
      if (bl[k].v < bl[k - 1].v) { bl[k - 1] = { v: (bl[k - 1].v * bl[k - 1].n + bl[k].v * bl[k].n) / (bl[k - 1].n + bl[k].n), n: bl[k - 1].n + bl[k].n }; bl.splice(k, 1); k = Math.max(0, k - 2); }
    }
    let xs: number[] = [];
    bl.forEach((b) => { for (let j = 0; j < b.n; j++) xs.push(b.v); });
    xs = xs.map((v, j) => v + j * gap);
    for (k = 0; k < xs.length; k++) xs[k] = Math.max(xs[k], 36 + k * gap);
    for (k = xs.length - 1; k >= 0; k--) xs[k] = Math.min(xs[k], 604 - (xs.length - 1 - k) * gap);
    const topY = Math.max(VB.top, G - B.H - 58);
    zs.forEach((z, k2) => { scene.balloons[z.id] = [r1(xs[k2]), row === "top" ? topY : VB.bottom]; });
  });
  const leaders = DIAGRAM_ZONES.map((z) => {
    const b = scene.balloons[z.id], a = scene.anchors[z.id], ky = z.row === "top" ? b[1] + 34 : b[1] - 34;
    return '<g class="lead" data-zone="' + z.id + '" data-layer="' + z.layer + '"><path d="M' + b[0] + " " + b[1] + "L" + b[0] + " " + ky + "L" + a[0] + " " + a[1] + '"/><circle cx="' + a[0] + '" cy="' + a[1] + '" r="2.6"/></g>';
  }).join("");

  /* — إطار التكبير لكل نقطة: يحيط بدبابيس قطعها — */
  DIAGRAM_ZONES.forEach((z) => {
    const xs: number[] = [], ys: number[] = [];
    z.parts.forEach((p) => { const q = scene.pins[z.id + ":" + p]; if (q && !(z.remote && z.remote.indexOf(p) >= 0)) { xs.push(q[0]); ys.push(q[1]); } });
    const x0 = Math.min(...xs) - 30, x1 = Math.max(...xs) + 30, y0 = Math.min(...ys) - 26, y1 = Math.max(...ys) + 26;
    let w = Math.max(x1 - x0, 150), hh = Math.max(y1 - y0, 150 * VB.h / VB.w);
    const ar_ = VB.w / VB.h;
    if (w / hh > ar_) hh = w / ar_; else w = hh * ar_;
    scene.frames[z.id] = [r1((x0 + x1) / 2 - w / 2), r1((y0 + y1) / 2 - hh / 2), r1(w), r1(hh)];
  });

  /* — الأرض والمسطرة — */
  let ticks = "";
  for (let tx = 20; tx <= 620; tx += 25) ticks += "M" + tx + " " + G + "v" + ((tx - 20) % 100 === 0 ? 7 : (tx - 20) % 50 === 0 ? 4.5 : 2.5);
  const ground = '<ellipse class="shadow" cx="' + X(B.L / 2) + '" cy="' + (G + 1.5) + '" rx="' + r1(B.L * 0.5) + '" ry="5"/>' +
    '<path class="ground" d="M20 ' + G + 'H620"/><path class="ticks" d="' + ticks + '"/>' +
    '<path class="scale" d="M520 ' + (G + 16) + 'v6h100v-6"/>';

  const svg =
    '<g class="g-ground">' + ground + "</g>" +
    '<g class="g-body">' + body + bodyLines + "</g>" +
    '<g class="g-ctx">' + S.ctx.join("") + "</g>" +
    '<g class="g-wheels">' + wheel(B.fa) + wheel(B.ra) + "</g>" +
    '<g class="g-sys">' + S.mech.join("") + S.chas.join("") + S.ac.join("") + S.elec.join("") + "</g>" +
    '<g class="g-flow">' + S.flow.join("") + "</g>" +
    '<g class="g-out">' + path("b-out", outline) + "</g>" +
    '<g class="g-lead">' + leaders + "</g>";
  return { svg, scene };
}
