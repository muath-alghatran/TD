import { describe, expect, it } from "vitest";
import { SAMPLE_CERTIFICATE, SAMPLE_PDF_PATH } from "./certificate-sample";
import { angleInRange, formatAngle, maskPhone } from "./certificate-schema";

/* وثيقة المثال توضيحية لا تُقرأ على أنها وثيقة حقيقية لعميل */
describe("نموذج وثيقة الصيانة", () => {
  it("موسوم بأنه نموذج، ورقمه ليس رقم وثيقة حقيقية", () => {
    expect(SAMPLE_CERTIFICATE.sample).toBe(true);
    expect(SAMPLE_CERTIFICATE.number).toBe("TD-K-SAMPLE");
  });

  it("رقم الهيكل مموّه وموسوم مثالاً", () => {
    const { vin, vinIsExample } = SAMPLE_CERTIFICATE.vehicle;
    expect(vinIsExample).toBe(true);
    expect(vin).toContain("•");
    expect(vin.replace(/•/g, "").length).toBeLessThan(17);
  });

  it("القطع المركبة بجودتها: دينمو وكالة، ومقص أمامي درجة أولى، وطقم مفاتيح بلا جودة", () => {
    const names = SAMPLE_CERTIFICATE.parts.map((p) => `${p.name}:${p.grade ?? ""}`);
    expect(names).toEqual(["دينمو:وكالة", "مقص أمامي:درجة أولى", "طقم مفاتيح بصمة:"]);
  });

  it("الخدمات المنفذة من التخصصين: الكهرباء والميزان", () => {
    expect(SAMPLE_CERTIFICATE.services).toContain("فحص كهرباء وكمبيوتر");
    expect(SAMPLE_CERTIFICATE.services).toContain("ميزان أذرعة بالكمبيوتر");
  });

  it("الكشفية فيها البطارية والشحن والسلف والحساسات والأعطال، قبل وبعد", () => {
    const labels = SAMPLE_CERTIFICATE.readings.map((r) => r.label).join(" ");
    for (const word of ["البطارية", "الشحن", "السلف", "الحساسات", "الأعطال المقروءة", "الأعطال الممسوحة"]) expect(labels).toContain(word);
    expect(SAMPLE_CERTIFICATE.readings.every((r) => r.before && r.after)).toBe(true);
  });

  it("كشفية الميزان: زوايا العجلات الأربع قبل وبعد مع المدى، والكاستر للأمامية فقط، وكل «بعد» داخل المدى", () => {
    const wheels = SAMPLE_CERTIFICATE.alignment;
    expect(wheels.map((w) => w.wheel)).toEqual(["front-left", "front-right", "rear-left", "rear-right"]);
    expect(wheels.filter((w) => w.caster !== null).map((w) => w.wheel)).toEqual(["front-left", "front-right"]);
    for (const w of wheels) {
      for (const angle of [w.camber, w.caster, w.toe]) {
        if (!angle) continue;
        expect(angle.min).toBeLessThan(angle.max);
        expect(angleInRange(angle.after, angle), w.wheel).toBe(true);
      }
    }
    // في النموذج قراءات «قبل» خارج المدى لتظهر علامتها بالنص واللون
    expect(wheels.some((w) => !angleInRange(w.camber.before, w.camber) || !angleInRange(w.toe.before, w.toe))).toBe(true);
    expect(formatAngle(-1.4)).toBe("-1.40°");
  });

  it("رقم الجوال مموّه: آخر 3 أرقام فقط", () => {
    expect(SAMPLE_CERTIFICATE.phoneMasked).toBe("•••••••123");
    expect(maskPhone("0551234567")).toBe("•••••••567");
    expect(maskPhone("055 123 4567")).toBe("•••••••567");
  });

  it("خانتا صور قبل وبعد فارغتان باسميهما", () => {
    expect(SAMPLE_CERTIFICATE.photos).toEqual([
      { key: "before", label: "قبل", imageUrl: null },
      { key: "after", label: "بعد", imageUrl: null },
    ]);
  });

  it("لا سمكرة ولا دهان ولا ترهيم، ولا «مفتاحين» ولا «باقة»", () => {
    const text = JSON.stringify(SAMPLE_CERTIFICATE);
    for (const word of ["سمكرة", "دهان", "ترهيم", "مفتاحين", "باقة", "مؤسسة"]) expect(text).not.toContain(word);
  });

  it("الضمان لكل بند ببدايته، وبلا مدة مخترعة: «حسب القطعة وجودتها»", () => {
    expect(SAMPLE_CERTIFICATE.warranty?.term).toBe("حسب القطعة وجودتها");
    expect(SAMPLE_CERTIFICATE.warrantyItems).toHaveLength(3);
    expect(SAMPLE_CERTIFICATE.warrantyItems.every((w) => w.months === null && w.endsAt === null && w.startsAt === SAMPLE_CERTIFICATE.issuedAt)).toBe(true);
  });

  it("بيانات السيارة: الماركة والموديل والجيل والسنة، بلا كتابة حرة", () => {
    expect(SAMPLE_CERTIFICATE.vehicle).toMatchObject({ make: "هوندا", model: "أكورد", year: 2015, generationCode: "CR", generationLabel: "2012-2017", label: null });
  });

  it("مدة الضمان غير المحددة تُعرض بسطر جدول الضمان البديل، وبلا حالة توحي بمدة", () => {
    expect(SAMPLE_CERTIFICATE.warrantyPendingLine).toBe("مدة الضمان تتحدد مع تأكيد السعر");
    expect(SAMPLE_CERTIFICATE.warranty).not.toBeNull();
    expect(SAMPLE_CERTIFICATE.warranty?.status).toBeNull();
  });

  it("الرمز يفتح صفحة التحقق التوضيحية، والـPDF في public/samples", () => {
    expect(SAMPLE_CERTIFICATE.verifyUrl.endsWith("/verify/sample")).toBe(true);
    expect(SAMPLE_PDF_PATH).toBe("/samples/td-certificate-sample.pdf");
  });
});
