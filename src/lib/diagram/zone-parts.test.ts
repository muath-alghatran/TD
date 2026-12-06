import { describe, expect, it } from "vitest";
import { partCount, zoneAnchor, zoneFromHash, zonesWithParts, type ZonePart } from "./zone-parts";
import { DIAGRAM_ZONES } from "./zones";

describe("عدد قطع النقطة بصيغته العربية", () => {
  it("واحدة واثنتان باللفظ، ومن 3 إلى 10 «قطع»، ومن 11 «قطعة»", () => {
    expect(partCount(1)).toEqual({ n: null, word: "قطعة واحدة" });
    expect(partCount(2)).toEqual({ n: null, word: "قطعتان" });
    expect(partCount(3)).toEqual({ n: 3, word: "قطع" });
    expect(partCount(10)).toEqual({ n: 10, word: "قطع" });
    expect(partCount(11)).toEqual({ n: 11, word: "قطعة" });
    expect(partCount(24)).toEqual({ n: 24, word: "قطعة" });
  });

  it("النقطة الفارغة «لا قطع» بلا رقم", () => {
    expect(partCount(0)).toEqual({ n: null, word: "لا قطع" });
    expect(partCount(-1)).toEqual({ n: null, word: "لا قطع" });
  });
});

describe("رابط النقطة", () => {
  it("zoneAnchor و zoneFromHash متعاكستان لكل النقاط العشر", () => {
    expect(DIAGRAM_ZONES).toHaveLength(10);
    for (const zone of DIAGRAM_ZONES) {
      expect(zoneAnchor(zone.id)).toBe("dg-" + zone.id);
      expect(zoneFromHash("#" + zoneAnchor(zone.id))).toBe(zone.id);
      expect(zoneFromHash(zoneAnchor(zone.id))).toBe(zone.id);
    }
    expect(zoneFromHash("#dg-z7")).toBe("z7");
    expect(zoneFromHash("#dg-z10")).toBe("z10");
  });

  it("أي جزء آخر بعد # ليس نقطة", () => {
    for (const hash of ["", "#", "#dg-", "#dg-z0", "#dg-z11", "#dg-z77", "#z7", "#dg-Z7", "#dg-z7 ", "#dg-zones", "#sys-electrical", "##dg-z7", "#dg-z7?x=1"]) {
      expect(zoneFromHash(hash), hash).toBeNull();
    }
  });
});

describe("قطع كل نقطة", () => {
  const part = (key: string): ZonePart => ({ key, name: "اسم " + key, zone_id: "z1" });

  it("عشر نقاط دائماً، وكل نقطة بقطعها المنشورة فقط وبترتيب جدول النقاط", () => {
    const z7 = DIAGRAM_ZONES.find((z) => z.id === "z7");
    if (!z7) throw new Error("النقطة z7 غير موجودة");
    expect(z7.parts.length).toBeGreaterThan(2);
    // المنشور: آخر قطعة ثم أول قطعة من z7، بعكس ترتيب الجدول، ومعها قطعة لا نقطة لها في الجدول
    const published = [part(z7.parts[z7.parts.length - 1]), part("not_in_any_zone"), part(z7.parts[0])];
    const zones = zonesWithParts(published);
    expect(zones.map((z) => z.zone.id)).toEqual(DIAGRAM_ZONES.map((z) => z.id));
    const got = zones.find((z) => z.zone.id === "z7");
    expect(got?.parts.map((p) => p.key)).toEqual([z7.parts[0], z7.parts[z7.parts.length - 1]]);
    expect(got?.parts[0].name).toBe("اسم " + z7.parts[0]);
  });

  it("بلا قطع منشورة كل النقاط فارغة", () => {
    expect(zonesWithParts([]).every((z) => z.parts.length === 0)).toBe(true);
  });

  it("القطعة المكتوبة في نقطتين تظهر في الاثنتين", () => {
    const shared = DIAGRAM_ZONES.flatMap((z) => z.parts).find((key, i, all) => all.indexOf(key) !== i);
    if (!shared) return;
    const holders = zonesWithParts([part(shared)]).filter((z) => z.parts.length > 0);
    expect(holders.length).toBeGreaterThanOrEqual(2);
  });
});
