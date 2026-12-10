import { describe, expect, it } from "vitest";
import { MAINTENANCE_DOCUMENTS, type MaintenanceDocumentRow } from "@/data/maintenance-documents";
import { SERVICES } from "@/data/services";
import { TASFIYA_OFFERS } from "@/data/tasfiya-offers";
import { WARRANTY_PENDING_LINE, WARRANTY_RULES } from "@/data/warranty-rules";
import { angleInRange, todayIso, warrantyEnd, warrantyItemStatus } from "@/lib/certificate-schema";
import { documentView, getDocumentContext, getMaintenanceDocument, verifyPath, warrantyStatus } from "./documents";

const SAMPLE = MAINTENANCE_DOCUMENTS[0];

function withWarranty(items: MaintenanceDocumentRow["warranty_items"], status: MaintenanceDocumentRow["status"] = "valid"): MaintenanceDocumentRow {
  return { ...SAMPLE, status, warranty_items: items };
}

describe("وثائق الصيانة: القراءة والعرض العام", () => {
  it("الرمز يُبحث عنه في الجدول: sample موجودة، وغيرها null", async () => {
    expect((await getMaintenanceDocument("sample"))?.number).toBe("TD-K-SAMPLE");
    expect(await getMaintenanceDocument("nope")).toBeNull();
    expect(verifyPath("a b")).toBe("/verify/a%20b");
  });

  it("العرض العام: الجوال مموّه، والسطر البديل لمدة الضمان من جدول الضمان", () => {
    const view = documentView(SAMPLE, "2026-12-06", "https://example.test");
    expect(view.phoneMasked).toBe("•••••••123");
    expect(JSON.stringify(view)).not.toContain(SAMPLE.customer_phone);
    expect(view.warrantyPendingLine).toBe(WARRANTY_PENDING_LINE);
    expect(view.vehicle.label).toBeNull();
    expect(view.vehicle.year).toBe(2015);
  });

  it("علامة «خارج المدى»: قراءات «قبل» الخارجة في المثال أربع، وكل «بعد» داخل المدى", () => {
    const view = documentView(SAMPLE, "2026-12-06");
    const out = { before: 0, after: 0 };
    for (const w of view.alignment) {
      for (const angle of [w.camber, w.caster, w.toe]) {
        if (!angle) continue;
        if (!angleInRange(angle.before, angle)) out.before++;
        if (!angleInRange(angle.after, angle)) out.after++;
      }
    }
    expect(out).toEqual({ before: 4, after: 0 });
    // حدّا المدى داخلان
    expect(angleInRange(0.2, { min: 0, max: 0.2 })).toBe(true);
    expect(angleInRange(0, { min: 0, max: 0.2 })).toBe(true);
    expect(angleInRange(0.21, { min: 0, max: 0.2 })).toBe(false);
    expect(angleInRange(-0.01, { min: 0, max: 0.2 })).toBe(false);
  });

  it("حالة الضمان: بلا حالة ما دامت المدد غير محددة، وساري لبند لم ينتهِ، ومنتهي حين تنتهي كل البنود، وموقوف للملغاة أو المستبدلة", () => {
    expect(warrantyStatus(withWarranty([]), "2026-12-06")).toBeNull();
    // وثيقة المثال كل بنودها بلا مدة: لا حالة توحي بمدة، والسطر البديل يُعرض مكانها
    expect(warrantyStatus(SAMPLE, "2030-01-01")).toBeNull();
    const ended = { item: "دينمو", months: 6, starts_at: "2026-01-01", ends_at: "2026-07-01" };
    const running = { item: "مقص", months: 12, starts_at: "2026-01-01", ends_at: "2027-01-01" };
    const undated = { item: "حساس", months: null, starts_at: "2026-01-01", ends_at: null };
    expect(warrantyStatus(withWarranty([ended, running]), "2026-12-06")).toBe("ساري");
    expect(warrantyStatus(withWarranty([ended]), "2026-12-06")).toBe("منتهي");
    expect(warrantyStatus(withWarranty([ended]), "2026-07-01")).toBe("ساري");
    expect(warrantyStatus(withWarranty([undated]), "2026-12-06")).toBeNull();
    expect(warrantyStatus(withWarranty([running, undated]), "2026-12-06")).toBe("ساري");
    // بند انتهى وبند بلا مدة: لا «منتهي» للكل ولا «ساري» بلا مدة
    expect(warrantyStatus(withWarranty([ended, undated]), "2026-12-06")).toBeNull();
    expect(warrantyStatus(withWarranty([running], "revoked"), "2026-12-06")).toBe("موقوف");
    expect(warrantyStatus(withWarranty([undated], "revoked"), "2026-12-06")).toBe("موقوف");
    expect(warrantyStatus(withWarranty([running], "superseded"), "2026-12-06")).toBe("موقوف");

    expect(warrantyItemStatus({ endsAt: "2026-07-01" }, "2026-12-06", "ساري")).toBe("منتهي");
    expect(warrantyItemStatus({ endsAt: "2027-01-01" }, "2026-12-06", "ساري")).toBe("ساري");
    expect(warrantyItemStatus({ endsAt: null }, "2026-12-06", "ساري")).toBeNull();
    expect(warrantyItemStatus({ endsAt: null }, "2026-12-06", null)).toBeNull();
    expect(warrantyItemStatus({ endsAt: null }, "2026-12-06", "موقوف")).toBe("موقوف");
    expect(warrantyItemStatus({ endsAt: "2027-01-01" }, "2026-12-06", "موقوف")).toBe("موقوف");
  });

  it("نهاية الضمان من بدايته ومدته، وبلا مدة لا نهاية", () => {
    expect(warrantyEnd("2026-12-06", null)).toBeNull();
    expect(warrantyEnd("2026-12-06", 6)).toBe("2027-06-06");
    expect(warrantyEnd("2026-01-31", 1)).toBe("2026-02-28");
    expect(warrantyEnd("2026-12-06", 12)).toBe("2027-12-06");
  });

  it("تاريخ اليوم بتوقيت الرياض", () => {
    expect(todayIso(new Date("2026-12-05T22:30:00Z"))).toBe("2026-12-06");
    expect(todayIso(new Date("2026-12-05T20:30:00Z"))).toBe("2026-12-05");
  });

  it("سياق التوليد: كل خدمة بتخصصها، وكل عرض بقطعه، والمدد من جدول الضمان، وقابل للتسلسل", async () => {
    const context = await getDocumentContext();
    for (const s of SERVICES) expect(context.serviceSpecialty[s.slug], s.slug).toBe(s.specialty);
    for (const o of TASFIYA_OFFERS) expect(context.offerParts[o.slug]?.length, o.slug).toBeGreaterThan(0);
    expect(context.partTypes.alternator).toEqual({ system: "electrical", category: "electrical" });
    expect(context.warrantyRules).toEqual([...WARRANTY_RULES]);
    expect(context.grades.map((g) => g.name)).toEqual(["وكالة", "درجة أولى"]);
    expect(context.pendingLine).toBe(WARRANTY_PENDING_LINE);
    expect(context.vehicles["toyota-camry"]).toEqual({ make: "تويوتا", model: "كامري" });
    expect(context.emptyPhotoSlots.map((p) => [p.label, p.image_url])).toEqual([
      ["قبل", null],
      ["بعد", null],
    ]);
    expect(JSON.parse(JSON.stringify(context))).toEqual(context);
  });
});
