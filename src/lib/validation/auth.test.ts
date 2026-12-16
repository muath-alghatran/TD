/**
 * مخططات مدخلات الدخول: تطبيع الجوال والأرقام العربية، وكود من 6 أرقام، وسيارات «كراجي» التي لا تطابق
 * تُترك ولا تُفشل الدخول، ومسار الرجوع داخل اللوحة فقط، وكلمة المرور الجديدة.
 */
import { describe, expect, it } from "vitest";
import { CUSTOMER_MESSAGES, STAFF_MESSAGES } from "@/lib/db/auth/messages";
import {
  changePasswordSchema,
  firstIssue,
  otpCodeSchema,
  parseGarage,
  safeAdminNext,
  sendCodeSchema,
  staffSignInSchema,
  totpCodeSchema,
  verifyCodeSchema,
  verifyMfaSchema,
} from "./auth";

const GARAGE_ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";

describe("دخول العميل", () => {
  it("الجوال بأي صيغة ← 05xxxxxxxx، والاسم مقصوص", () => {
    expect(sendCodeSchema.parse({ name: "  سعد ", phone: "+966 50 000 0001" })).toEqual({ name: "سعد", phone: "0500000001" });
    expect(sendCodeSchema.parse({ name: "سعد", phone: "٠٥٠٠٠٠٠٠٠٢" }).phone).toBe("0500000002");
  });

  it("الأخطاء برسائل النموذج نفسها وبحقلها", () => {
    const noName = sendCodeSchema.safeParse({ name: "س", phone: "0500000001" });
    expect(noName.success).toBe(false);
    if (!noName.success) expect(firstIssue(noName.error)).toEqual({ message: CUSTOMER_MESSAGES.name, field: "name" });
    const badPhone = sendCodeSchema.safeParse({ name: "سعد", phone: "0400000001" });
    if (!badPhone.success) expect(firstIssue(badPhone.error)).toEqual({ message: CUSTOMER_MESSAGES.phone, field: "phone" });
  });

  it("الكود 6 أرقام لاتينية أو عربية", () => {
    expect(otpCodeSchema.parse("١٢٣٤٥٦")).toBe("123456");
    expect(otpCodeSchema.safeParse("12345").success).toBe(false);
    expect(otpCodeSchema.safeParse("1234567").success).toBe(false);
  });

  it("كراجي: الصالح يُرفع، والتالف يُترك، والحد 20", () => {
    const parsed = verifyCodeSchema.parse({
      name: "سعد",
      phone: "0500000001",
      code: "123456",
      garage: [
        { id: GARAGE_ID, make: "تويوتا", model: "كامري", year: 2022, trim: "", vin: "", plate: "—", savedAt: "x", body: "sedan" },
        { id: "not-a-uuid", make: "x" },
        "junk",
      ],
    });
    expect(parsed.garage).toEqual([{ id: GARAGE_ID, make: "تويوتا", model: "كامري", year: 2022, trim: "", vin: "", plate: "—" }]);
    expect(verifyCodeSchema.parse({ name: "سعد", phone: "0500000001", code: "123456" }).garage).toEqual([]);
    expect(parseGarage(Array.from({ length: 30 }, () => ({ id: GARAGE_ID })))).toHaveLength(20);
    expect(verifyCodeSchema.safeParse({ name: "سعد", phone: "0500000001", code: "123456", garage: Array.from({ length: 21 }, () => ({})) }).success).toBe(false);
  });
});

describe("دخول الموظفين", () => {
  it("اسم المستخدم بالحروف الصغيرة، ومسار الرجوع داخل اللوحة", () => {
    expect(staffSignInSchema.parse({ username: " Moath ", password: "x", next: "/admin/orders?stage=new" })).toEqual({
      username: "moath",
      password: "x",
      next: "/admin/orders?stage=new",
    });
    expect(staffSignInSchema.safeParse({ username: "مع", password: "x" }).success).toBe(false);
    expect(staffSignInSchema.safeParse({ username: "moath", password: "" }).success).toBe(false);
  });

  it("safeAdminNext: لا روابط خارجية ولا رجوع لخطوات الدخول", () => {
    expect(safeAdminNext("/admin/prices")).toBe("/admin/prices");
    expect(safeAdminNext("https://evil.test/admin")).toBe("/admin");
    expect(safeAdminNext("//evil.test")).toBe("/admin");
    expect(safeAdminNext("/administrator")).toBe("/admin");
    expect(safeAdminNext("/admin/login?next=/admin")).toBe("/admin");
    expect(safeAdminNext("/admin/mfa")).toBe("/admin");
    expect(safeAdminNext("/orders")).toBe("/admin");
    expect(safeAdminNext(undefined)).toBe("/admin");
  });

  it("كلمة المرور الجديدة: 10 أحرف بحروف وأرقام، والتأكيد مطابق", () => {
    expect(changePasswordSchema.safeParse({ password: "short1", confirm: "short1" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ password: "onlyletters", confirm: "onlyletters" }).success).toBe(false);
    const mismatch = changePasswordSchema.safeParse({ password: "garage-2026x", confirm: "garage-2026y" });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) expect(firstIssue(mismatch.error)).toEqual({ message: STAFF_MESSAGES.mismatch, field: "confirm" });
    expect(changePasswordSchema.parse({ password: "garage-2026x", confirm: "garage-2026x" }).next).toBe("/admin");
  });

  it("كود تطبيق التحقق، وfactorId فارغ = تحدٍّ بالعامل المسجّل", () => {
    expect(totpCodeSchema.parse("٠١٢٣٤٥")).toBe("012345");
    expect(verifyMfaSchema.parse({ factorId: "", code: "123456" })).toEqual({ factorId: undefined, code: "123456", next: "/admin" });
    expect(verifyMfaSchema.parse({ factorId: GARAGE_ID, code: "123456", next: "/admin/users" }).factorId).toBe(GARAGE_ID);
    expect(verifyMfaSchema.safeParse({ factorId: "x", code: "123456" }).success).toBe(false);
  });
});
