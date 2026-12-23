import { describe, expect, it } from "vitest";
import { guardCsvFormula } from "./csv";

describe("تحصين خلية CSV من الصيغ", () => {
  it("ما يبدأ بعلامة صيغة يُسبق بفاصلة عليا", () => {
    for (const text of ["=SUM(A1)", "+966500000001", "-SUM(A1)", "-1+1", "@cmd", "\tx", "\rx", "-", "--5", "-5%", "-1e3", "- 5", "-.5", "-1,5", "-1\n=1+1"]) {
      expect(guardCsvFormula(text), text).toBe(`'${text}`);
    }
  });

  it("سطر جديد أو مسافات قبل العلامة، والعلامات بعرضها الكامل", () => {
    for (const text of ["\n=1+1", "\nx", " =1+1", "   @cmd", "\u00a0=1+1", " -5", "＝1+1", "＋1", "－1", "＠cmd", " ＝1+1"]) {
      expect(guardCsvFormula(text), JSON.stringify(text)).toBe(`'${text}`);
    }
  });

  it("العدد الصريح يبقى رقماً ولو كان سالباً، فيدخل في جمع العمود", () => {
    for (const text of ["-120.50", "-5", "0", "350.00", "-0.05"]) expect(guardCsvFormula(text), text).toBe(text);
  });

  it("النص العادي كما هو", () => {
    for (const text of ["TD-00007", "عدول", "", "5-3", "a=b", " عدول", "ملاحظة\n=1+1", "0;=1+1"]) expect(guardCsvFormula(text), text).toBe(text);
  });
});
