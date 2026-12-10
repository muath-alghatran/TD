import { describe, expect, it } from "vitest";
import { GARAGE_STORAGE_KEY } from "./garage";
import { VEHICLE_SHAPE_ATTR, VEHICLE_SHAPE_INIT_SCRIPT, VEHICLE_SHAPE_KEY } from "./vehicle-shape";

interface World {
  /** علامة شكل مسودة الجلسة كما يسجلها useVehicleChoice */
  flag?: string;
  /** نص كراجي المخزّن */
  garage?: string;
  path?: string;
  search?: string;
  /** التخزين يرمي (تصفح خاص مقفل) */
  blocked?: boolean;
}

/** يشغّل السكربت كما يشغّله المتصفح قبل أول رسم، ويرجّع السمة التي وضعها على <html> */
function run({ flag, garage, path = "/keys", search = "", blocked = false }: World): string | undefined {
  const attrs: Record<string, string> = {};
  const storage = (items: Record<string, string | undefined>) => ({
    getItem(key: string): string | null {
      if (blocked) throw new Error("SecurityError");
      return items[key] ?? null;
    },
  });
  const win = {
    sessionStorage: storage({ [VEHICLE_SHAPE_KEY]: flag }),
    localStorage: storage({ [GARAGE_STORAGE_KEY]: garage }),
  };
  const doc = { documentElement: { setAttribute: (name: string, value: string) => void (attrs[name] = value) } };
  new Function("window", "document", "location", VEHICLE_SHAPE_INIT_SCRIPT)(win, doc, { pathname: path, search });
  return attrs[VEHICLE_SHAPE_ATTR];
}

const GARAGE = JSON.stringify([{ id: "g-1" }, { id: "g 2" }]);

describe("سكربت شكل حقل السيارة قبل أول رسم", () => {
  it("زائر بلا سيارة محفوظة: المنتقي المفتوح", () => {
    expect(run({})).toBe("open");
    expect(run({ garage: "[]" })).toBe("open");
  });

  it("جلسة جديدة وفي كراجي سيارة: الشريحة", () => {
    expect(run({ garage: GARAGE })).toBe("chip");
  });

  it("علامة مسودة الجلسة تغلب كراجي", () => {
    expect(run({ flag: "chip" })).toBe("chip");
    expect(run({ flag: "open", garage: GARAGE })).toBe("open");
  });

  it("علامة غير معروفة تُهمل", () => {
    expect(run({ flag: "wide" })).toBe("open");
    expect(run({ flag: "wide", garage: GARAGE })).toBe("chip");
  });

  it("‎?vehicle=‎ لسيارة من كراجي شريحة في القطع والحجز فقط", () => {
    expect(run({ flag: "open", garage: GARAGE, path: "/booking", search: "?vehicle=g-1" })).toBe("chip");
    expect(run({ flag: "open", garage: GARAGE, path: "/parts/", search: "?system=electrical&vehicle=g+2" })).toBe("chip");
    expect(run({ flag: "open", garage: GARAGE, path: "/parts", search: "?vehicle=g%202" })).toBe("chip");
    expect(run({ flag: "open", garage: GARAGE, path: "/booking", search: "?vehicle=missing" })).toBe("open");
    expect(run({ flag: "open", garage: GARAGE, path: "/keys", search: "?vehicle=g-1" })).toBe("open");
  });

  it("‎?new=1‎ في القطع منتقٍ مفتوح ولو لها سيارة، ولا يُقرأ في غيرها", () => {
    expect(run({ garage: GARAGE, path: "/parts", search: "?new=1" })).toBe("open");
    expect(run({ flag: "chip", path: "/parts", search: "?vehicle=g-1&new=1" })).toBe("open");
    expect(run({ garage: GARAGE, path: "/parts", search: "?new=10" })).toBe("chip");
    expect(run({ garage: GARAGE, path: "/booking", search: "?new=1" })).toBe("chip");
  });

  it("تخزين تالف أو مقفل: المنتقي المفتوح، والسمة توضع دائماً", () => {
    expect(run({ garage: "{oops" })).toBe("open");
    expect(run({ garage: '{"id":"g-1"}' })).toBe("open");
    expect(run({ garage: GARAGE, blocked: true })).toBe("open");
  });

  it("السكربت نص واحد بلا وسم إغلاق ولا سطر جديد", () => {
    expect(VEHICLE_SHAPE_INIT_SCRIPT).not.toMatch(/<\/|\n/);
  });
});
