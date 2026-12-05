import { describe, expect, it } from "vitest";
import { PART_CATEGORIES } from "@/data/part-categories";
import { PART_TYPES } from "@/data/part-types";
import { ELECTRICAL_ZONES, catalogGroupsInZone, zoneOfCatalogType } from "./diagram-zones";

// المخطط الحالي (نقطتان) يعرض قطع الكهرباء والتكييف فقط حتى يُستبدل بمخطط v2.0 في المرحلة 3
const categories = PART_CATEGORIES.filter((c) => c.system === "electrical" || c.system === "ac").sort((a, b) => a.sort - b.sort);
const types = PART_TYPES.filter((t) => t.system === "electrical" || t.system === "ac").sort((a, b) => a.sort - b.sort);

describe("نقاط مخطط السيارة لقطع الكهرباء والمكيف", () => {
  it("المخطط يعرض نقطتي طبقة «كهرباء» فقط", () => {
    expect(ELECTRICAL_ZONES.map((z) => z.name)).toEqual(["الكهرباء والبطارية", "المقصورة والتكييف"]);
  });

  it("كل نوع في الكتالوج له نقطة واحدة من النقطتين", () => {
    const ids = new Set(ELECTRICAL_ZONES.map((z) => z.id));
    for (const type of types) expect(ids.has(zoneOfCatalogType(type)), type.key).toBe(true);
    const total = ELECTRICAL_ZONES.reduce(
      (n, zone) => n + catalogGroupsInZone(zone.id, categories, types).reduce((m, group) => m + group.types.length, 0),
      0,
    );
    expect(total).toBe(types.length);
  });

  it("المكيف وما في المقصورة في نقطة التكييف، وباقي الكهرباء في نقطة البطارية", () => {
    const zoneOf = (key: string) => zoneOfCatalogType(types.find((t) => t.key === key)!);
    expect(zoneOf("ac_compressor")).toBe("Z5");
    expect(zoneOf("cabin_filter")).toBe("Z5");
    expect(zoneOf("window_regulator")).toBe("Z5");
    expect(zoneOf("clock_spring")).toBe("Z5");
    expect(zoneOf("battery")).toBe("Z4");
    expect(zoneOf("alternator")).toBe("Z4");
    expect(zoneOf("spark_plugs")).toBe("Z4");
    expect(zoneOf("bulbs")).toBe("Z4");
  });

  it("نقطة التكييف تبدأ بفئة المكيف، والباقي بترتيب الكتالوج", () => {
    expect(catalogGroupsInZone("Z5", categories, types).map((g) => g.category.key)).toEqual(["ac", "electrical"]);
    expect(catalogGroupsInZone("Z4", categories, types).map((g) => g.category.key)).toEqual(["electrical", "lights"]);
  });
});
