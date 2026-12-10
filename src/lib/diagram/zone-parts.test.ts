import { describe, expect, it } from "vitest";
import { SERVICES } from "@/data/services";
import { parseBookingPrefill } from "@/lib/request-services";
import { partCount, zoneAnchor, zoneBookingHref, zoneBookingNote, zoneFromHash, zonesWithParts, type ZonePart } from "./zone-parts";
import { looksLikeZoneHash } from "./zone-hash";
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
      // فحص الشكل الذي يحمّل به LazyDiagram منطق المخطط يقبل رابط كل نقطة
      expect(looksLikeZoneHash("#" + zoneAnchor(zone.id))).toBe(true);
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

describe("زر «احجز فحص لهذي المنطقة» (برومت v2.1، القسم 7)", () => {
  const service = (id: string) => DIAGRAM_ZONES.find((z) => z.id === id)!.booking_service;

  it("الكهرباء z1–z3 لفحص الكهرباء، والتكييف z4 لكهرباء المكيف، وعضلات السيارة z7 وz8 لفحصها", () => {
    expect(["z1", "z2", "z3"].map(service)).toEqual(["electrical-check", "electrical-check", "electrical-check"]);
    expect(service("z4")).toBe("ac-electrical");
    expect(["z7", "z8"].map(service)).toEqual(["suspension-check", "suspension-check"]);
  });

  it("نقاط الميكانيكا العامة z5 وz6 وz9 وz10 بلا خدمة، فلا رابط لها", () => {
    for (const id of ["z5", "z6", "z9", "z10"]) {
      const zone = DIAGRAM_ZONES.find((z) => z.id === id)!;
      expect(zone.layer).toBe("mechanics");
      expect(zone.booking_service).toBeNull();
      expect(zoneBookingHref(zone)).toBeNull();
    }
  });

  it("كل خدمة مكتوبة في الجدول خدمة حجز منشورة", () => {
    const published = new Set(SERVICES.filter((s) => s.published).map((s) => s.slug));
    for (const zone of DIAGRAM_ZONES) {
      if (zone.booking_service !== null) expect(published.has(zone.booking_service), zone.id).toBe(true);
    }
  });

  it("الرابط يحمل الخدمة واسم النقطة كما يكتبه المخطط، وصفحة الحجز تقرؤه: الخدمة مختارة والنص في الملاحظات", () => {
    const slugs = SERVICES.map((s) => s.slug);
    for (const zone of DIAGRAM_ZONES) {
      const href = zoneBookingHref(zone);
      if (href === null) continue;
      expect(href).not.toMatch(/[\u0600-\u06ff ]/);
      const url = new URL(href, "http://td.test");
      expect(url.pathname).toBe("/booking");
      expect(url.searchParams.getAll("service")).toEqual([zone.booking_service]);
      expect(url.searchParams.get("note")).toBe(zoneBookingNote(zone));
      expect(zoneBookingNote(zone)).toContain(zone.name);
      const prefill = parseBookingPrefill({ service: url.searchParams.getAll("service"), note: url.searchParams.get("note") ?? undefined }, slugs);
      expect(prefill).toEqual({ services: [zone.booking_service], problem: "", notes: zoneBookingNote(zone) });
    }
    expect(zoneBookingHref(DIAGRAM_ZONES.find((z) => z.id === "z7")!)).toBe(
      "/booking?service=suspension-check&note=" + encodeURIComponent("فحص منطقة: عضلات السيارة والدركسون الأمامية"),
    );
  });
});

describe("شكل رابط النقطة (zone-hash)", () => {
  it("يقبل ‎#dg-zN‎ فقط: لا روابط أقسام الصفحة الأخرى ولا الرابط الفارغ", () => {
    for (const hash of ["", "#", "#sys-electrical", "#dg-zones", "#dg-z", "#dg-z7x", "#main"]) expect(looksLikeZoneHash(hash), hash).toBe(false);
    expect(looksLikeZoneHash("#dg-z77")).toBe(true);
  });
});
