import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { PART_TYPES } from "@/data/part-types";
import { BODY_TYPES } from "@/data/vehicles";
import { DIAGRAM_BODIES, diagramBody } from "./bodies";
import { SEDAN_MID } from "./bodies/sedan-mid";
import { SUV_LARGE } from "./bodies/suv-large";
import { PART_ICONS, partIcon } from "./icons";
import { VB, type BodySpec, type DiagramScene } from "./model";
import { renderCar } from "./render";
import { diagramStateCss } from "./state-css";
import { DIAGRAM_LAYERS, DIAGRAM_ZONES, zoneById, zonesOfLayer } from "./zones";

/* ————— النموذج المرجعي: يُشغَّل سكربته كما هو داخل node:vm ————— */

type ReferenceScene = Pick<DiagramScene, "pins" | "anchors" | "balloons" | "frames" | "car" | "scaleLabel">;

interface ReferenceTdd {
  VB: Record<string, number>;
  ICONS: Record<string, string>;
  LAYERS: { id: string; name: string }[];
  ZONES: { id: string; n: number; layer: string; row: string; name: string; parts: string[]; remote?: string[] }[];
  BODIES: Record<string, unknown>;
  renderCar(key: string): { svg: string; scene: ReferenceScene };
}

const html = readFileSync(new URL("../../../docs/design/v2/vehicle-diagram.html", import.meta.url), "utf8");
const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
// القسم الثالث (السلوك) يحتاج DOM، فنقطع قبله: يبقى قسم الأشكال وقسم مولّد الرسم
const behaviourAt = script.indexOf("/* مخطط السيارة — السلوك");
if (behaviourAt < 0) throw new Error("قسم السلوك غير موجود في سكربت النموذج المرجعي");

const sandbox: { TDD?: ReferenceTdd } = {};
vm.runInNewContext(script.slice(0, behaviourAt), sandbox);
if (!sandbox.TDD) throw new Error("النموذج المرجعي لم يعرّف TDD");
const TDD = sandbox.TDD;

// stateCss معرّفة في قسم السلوك: نأخذ نص الدالة وحدها ونشغّلها على TDD المرجعي
const stateCssSource = /T\.stateCss = function \(\) \{[\s\S]*?\n {2}\};/.exec(script.slice(behaviourAt))?.[0];
if (!stateCssSource) throw new Error("الدالة stateCss غير موجودة في سكربت النموذج المرجعي");
const referenceStateCss: unknown = vm.runInContext("(function (T) { " + stateCssSource + " return T.stateCss(); })(TDD)", sandbox);

/** أول موضع يختلف فيه نصان مع ما حوله، أو null عند التطابق: أوضح من فرق نص طوله 25 ألف حرف */
function firstDiff(mine: string, reference: string): string | null {
  if (mine === reference) return null;
  let i = 0;
  while (i < mine.length && i < reference.length && mine[i] === reference[i]) i++;
  const around = (s: string) => s.slice(Math.max(0, i - 60), i + 60);
  return `عند الحرف ${i}: عندنا «${around(mine)}» وفي المرجع «${around(reference)}»`;
}

/** الرسم نفسه من المولّد المرجعي لمواصفات من عندنا: تدخل BODIES المرجعي بمفتاح مؤقت */
function referenceRender(spec: BodySpec): { svg: string; scene: ReferenceScene } {
  TDD.BODIES.__probe = spec;
  try {
    return TDD.renderCar("__probe");
  } finally {
    delete TDD.BODIES.__probe;
  }
}

function expectSameScene(mine: DiagramScene, reference: ReferenceScene): void {
  expect(mine.pins).toEqual(reference.pins);
  expect(mine.anchors).toEqual(reference.anchors);
  expect(mine.balloons).toEqual(reference.balloons);
  expect(mine.frames).toEqual(reference.frames);
  expect(mine.car).toEqual(reference.car);
  expect(mine.scaleLabel).toEqual(reference.scaleLabel);
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

describe("مطابقة النموذج المرجعي", () => {
  it("سكربت المرجع اشتغل وفيه الهيكلان المرسومان", () => {
    expect(Object.keys(TDD.BODIES)).toEqual(["sedan-mid", "suv-large"]);
    expect(TDD.VB).toEqual(VB);
  });

  it.each([
    ["sedan-mid", SEDAN_MID],
    ["suv-large", SUV_LARGE],
  ] as const)("رسم %s يطابق المرجع حرفاً بحرف", (key, spec) => {
    const reference = TDD.renderCar(key);
    const mine = renderCar(spec);
    expect(firstDiff(mine.svg, reference.svg)).toBeNull();
    expect(mine.scene.key).toBe(key);
    expectSameScene(mine.scene, reference.scene);
  });

  it("المقارنة مع المرجع حساسة: فرق 0.1 في دبوس واحد أو حرف واحد في الرسم يكسرها", () => {
    const reference = TDD.renderCar("sedan-mid");
    const mine = renderCar(SEDAN_MID);
    mine.scene.pins["z1:battery"][0] += 0.1;
    expect(() => expectSameScene(mine.scene, reference.scene)).toThrow();
    expect(firstDiff(mine.svg.replace("286", "287"), reference.svg)).toContain("عند الحرف");
  });

  it("أشكال القطع الاثنان والأربعون تطابق المرجع", () => {
    expect(Object.keys(PART_ICONS)).toHaveLength(42);
    expect(PART_ICONS).toEqual(TDD.ICONS);
  });

  it("النقاط العشر والطبقات الخمس تطابق المرجع", () => {
    expect(DIAGRAM_ZONES).toHaveLength(10);
    // خدمة الحجز (booking_service) عمود من v2.1 ليس في النموذج المرجعي: يُقارن ما عداه
    expect(DIAGRAM_ZONES.map(({ booking_service, ...drawn }) => (void booking_service, drawn))).toEqual(TDD.ZONES);
    expect(DIAGRAM_LAYERS).toHaveLength(5);
    expect(DIAGRAM_LAYERS).toEqual(TDD.LAYERS);
  });

  it("قواعد الحالة تطابق stateCss في المرجع", () => {
    expect(typeof referenceStateCss).toBe("string");
    expect(firstDiff(diagramStateCss(), String(referenceStateCss))).toBeNull();
  });

  it("قواعد الحالة تقبل جذراً غير .tdd", () => {
    const css = diagramStateCss(".dg-root");
    expect(css).not.toContain(".tdd");
    expect(css).toBe(diagramStateCss().replaceAll(".tdd[", ".dg-root["));
  });
});

describe("النقاط والطبقات", () => {
  it("zoneById يرجع النقطة برقمها، ولا شيء لرقم غير موجود", () => {
    for (const zone of DIAGRAM_ZONES) expect(zoneById(zone.id)).toBe(zone);
    expect(DIAGRAM_ZONES.map((zone) => zone.id)).toEqual(["z1", "z2", "z3", "z4", "z5", "z6", "z7", "z8", "z9", "z10"]);
    expect(DIAGRAM_ZONES.map((zone) => zone.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(zoneById("z11")).toBeUndefined();
  });

  it("zonesOfLayer: «الكل» يرجع العشر، وكل طبقة نقاطها فقط", () => {
    expect(zonesOfLayer("all")).toHaveLength(10);
    const counted = DIAGRAM_LAYERS.filter((layer) => layer.id !== "all").map((layer) => {
      const zones = zonesOfLayer(layer.id);
      expect(zones.length, layer.id).toBeGreaterThan(0);
      for (const zone of zones) expect(zone.layer).toBe(layer.id);
      return zones.length;
    });
    expect(counted.reduce((a, b) => a + b, 0)).toBe(10);
  });
});

describe("الهياكل العشرة", () => {
  it("لكل مفتاح في BODY_TYPES هيكل بنفس المفتاح", () => {
    expect(Object.keys(DIAGRAM_BODIES)).toEqual(BODY_TYPES.map((body) => body.key));
    for (const body of BODY_TYPES) {
      expect(DIAGRAM_BODIES[body.key].key).toBe(body.key);
      expect(diagramBody(body.key)).toBe(DIAGRAM_BODIES[body.key]);
    }
  });
});

describe.each(Object.values(DIAGRAM_BODIES).map((spec) => [spec.key, spec] as const))("هيكل %s", (_key, spec) => {
  // الرسم يُحسب عند أول اختبار يحتاجه، فخطأ المواصفات يظهر في اختبارات هيكله فقط
  let cached: ReturnType<typeof renderCar> | undefined;
  const drawn = () => (cached ??= renderCar(spec));

  it("الرسم بلا قيم فاسدة", () => {
    expect(drawn().svg).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("كل قطعة في كل نقطة لها دبوس", () => {
    const { pins } = drawn().scene;
    for (const zone of DIAGRAM_ZONES) {
      for (const part of zone.parts) {
        const pin = pins[zone.id + ":" + part];
        expect(pin, zone.id + ":" + part).toBeDefined();
        expect(pin.every(Number.isFinite), zone.id + ":" + part).toBe(true);
      }
    }
  });

  it("إطار كل نقطة أرقام محددة وعرضه 150 على الأقل", () => {
    const { frames } = drawn().scene;
    for (const zone of DIAGRAM_ZONES) {
      const frame = frames[zone.id];
      expect(frame, zone.id).toHaveLength(4);
      expect(frame.every(Number.isFinite), zone.id).toBe(true);
      expect(frame[2], zone.id).toBeGreaterThanOrEqual(150);
    }
  });

  it("مرتكز كل نقطة داخل صندوق السيارة بهامش 12", () => {
    const { anchors, car } = drawn().scene;
    for (const zone of DIAGRAM_ZONES) {
      const [x, y] = anchors[zone.id];
      expect(x, zone.id).toBeGreaterThanOrEqual(car[0] - 12);
      expect(x, zone.id).toBeLessThanOrEqual(car[2] + 12);
      expect(y, zone.id).toBeGreaterThanOrEqual(car[1] - 12);
      expect(y, zone.id).toBeLessThanOrEqual(car[3] + 12);
    }
  });

  it("كل بالون داخل اللوحة", () => {
    const { balloons } = drawn().scene;
    for (const zone of DIAGRAM_ZONES) {
      const [x, y] = balloons[zone.id];
      expect(x, zone.id).toBeGreaterThanOrEqual(0);
      expect(x, zone.id).toBeLessThanOrEqual(VB.w);
      expect(y, zone.id).toBeGreaterThanOrEqual(0);
      expect(y, zone.id).toBeLessThanOrEqual(VB.h);
    }
  });

  it("صندوق السيارة بين 20 و620", () => {
    const { car } = drawn().scene;
    expect(car[0]).toBeGreaterThanOrEqual(20);
    expect(car[2]).toBeLessThanOrEqual(620);
  });

  it("الكفران على الأرض: مركز كل كفر على ارتفاع نصف قطره", () => {
    expect(spec.fa[1]).toBe(spec.R);
    expect(spec.ra[1]).toBe(spec.R);
  });

  it("المولّد المرجعي يعطي الرسم نفسه من هذه المواصفات", () => {
    const reference = referenceRender(spec);
    expect(firstDiff(drawn().svg, reference.svg)).toBeNull();
    expectSameScene(drawn().scene, reference.scene);
  });

  it("الرسم صرف: لا يغيّر المواصفات، وتكراره يعطي النص نفسه", () => {
    const frozen = deepFreeze(structuredClone(spec));
    const again = renderCar(frozen);
    expect(again.svg).toBe(drawn().svg);
    expect(again.scene).toEqual(drawn().scene);
  });
});

describe("ربط النقاط بجدول القطع", () => {
  const rows = new Map(PART_TYPES.map((row) => [row.key, row]));
  // القطعة المذكورة في أكثر من نقطة (اللمبات في z2 و z3) نقطتها في الجدول أول نقطة تذكرها
  const firstZone = new Map<string, string>();
  for (const zone of DIAGRAM_ZONES) for (const part of zone.parts) if (!firstZone.has(part)) firstZone.set(part, zone.id);

  it("كل قطعة في النقاط منشورة في part_types، ونظامها طبقة نقطتها", () => {
    for (const zone of DIAGRAM_ZONES) {
      for (const part of zone.parts) {
        const row = rows.get(part);
        expect(row, part).toBeDefined();
        expect(row?.published, part).toBe(true);
        expect(row?.system, part).toBe(zone.layer);
        expect(row?.zone_id, part).toBe(firstZone.get(part));
      }
    }
    expect(rows.get("bulbs")?.zone_id).toBe("z2");
  });

  it("كل نوع له نقطة في part_types مذكور في قطع نقطته", () => {
    for (const row of PART_TYPES) {
      if (row.zone_id) expect(zoneById(row.zone_id).parts, row.key).toContain(row.key);
    }
  });

  it("كل قطعة في النقاط لها شكل", () => {
    for (const part of firstZone.keys()) {
      expect(partIcon(part), part).toEqual(expect.stringContaining("<"));
      expect(PART_ICONS[part], part).toBe(partIcon(part));
    }
    expect(partIcon("constructor")).toBeNull();
    expect(partIcon("no_such_part")).toBeNull();
  });
});
