import { describe, expect, it } from "vitest";
import { SAMPLE_CERTIFICATE, SAMPLE_PDF_PATH } from "./certificate-sample";

/* نموذج الكشفية توضيحي لا يُقرأ على أنه تقرير حقيقي لعميل */
describe("نموذج الكشفية", () => {
  it("موسوم بأنه نموذج، ورقمه ليس رقم كشفية حقيقية", () => {
    expect(SAMPLE_CERTIFICATE.sample).toBe(true);
    expect(SAMPLE_CERTIFICATE.number).toBe("TD-K-SAMPLE");
  });

  it("رقم الهيكل مموّه وموسوم مثالاً", () => {
    const { vin, vinIsExample } = SAMPLE_CERTIFICATE.vehicle;
    expect(vinIsExample).toBe(true);
    expect(vin).toContain("•");
    expect(vin.replace(/•/g, "").length).toBeLessThan(17);
  });

  it("القطع المركبة: دينمو بجودة وكالة، ومفتاحين بصمة مع البرمجة", () => {
    const names = SAMPLE_CERTIFICATE.parts.map((p) => `${p.name}:${p.grade ?? ""}`);
    expect(names).toContain("دينمو:وكالة");
    expect(names).toContain("مفتاحين بصمة مع البرمجة:");
  });

  it("الكشفية فيها البطارية والشحن والسلف والحساسات والأعطال، قبل وبعد", () => {
    const labels = SAMPLE_CERTIFICATE.readings.map((r) => r.label).join(" ");
    for (const word of ["البطارية", "الشحن", "السلف", "الحساسات", "الأعطال المقروءة", "الأعطال الممسوحة"]) expect(labels).toContain(word);
    expect(SAMPLE_CERTIFICATE.readings.every((r) => r.before && r.after)).toBe(true);
  });

  it("لا سمكرة ولا دهان ولا ميزان", () => {
    const text = JSON.stringify(SAMPLE_CERTIFICATE);
    for (const word of ["سمكرة", "دهان", "رش", "ميزان", "ترهيم"]) expect(text).not.toContain(word);
  });

  it("الضمان «حسب القطعة وجودتها»", () => {
    expect(SAMPLE_CERTIFICATE.warranty?.term).toBe("حسب القطعة وجودتها");
  });

  it("الرمز يفتح صفحة التحقق التوضيحية، والـPDF في public/samples", () => {
    expect(SAMPLE_CERTIFICATE.verifyUrl.endsWith("/verify/sample")).toBe(true);
    expect(SAMPLE_PDF_PATH).toBe("/samples/td-certificate-sample.pdf");
  });
});
