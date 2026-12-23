/** رسائل الدخول بالأرقام اللاتينية وعدد الدقائق بصيغته، والبريد الاصطناعي للموظف */
import { describe, expect, it } from "vitest";
import { normalizeUsername, staffEmail, usernameFromEmail } from "./constants";
import { lockedMessage, minutesText, minutesUntil, staffLoginReason } from "./messages";

describe("الدقائق", () => {
  it("دقيقة، دقيقتين، 3-10 دقائق، 11 فأكثر دقيقة", () => {
    expect(minutesText(1)).toBe("دقيقة");
    expect(minutesText(2)).toBe("دقيقتين");
    expect(minutesText(7)).toBe("7 دقائق");
    expect(minutesText(15)).toBe("15 دقيقة");
    expect(minutesText(0)).toBe("دقيقة");
  });

  it("الباقي لأقرب دقيقة، ورسالة القفل", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    expect(minutesUntil("2026-12-16T12:15:00.004Z", now)).toBe(15);
    expect(minutesUntil("2026-12-16T12:00:10Z", now)).toBe(1);
    expect(lockedMessage("2026-12-16T12:02:00Z", now)).toBe("الحساب مقفول مؤقتاً بعد محاولات كثيرة. جرّب بعد دقيقتين.");
    expect(lockedMessage(null, now)).toBe("الحساب مقفول مؤقتاً بعد محاولات كثيرة. جرّب بعد ربع ساعة.");
  });

  it("سبب الرجوع لصفحة الدخول", () => {
    expect(staffLoginReason("revoked")).toBe("انتهت جلستك. ادخل مرة ثانية.");
    expect(staffLoginReason("x")).toBeNull();
  });
});

describe("البريد الاصطناعي (القرار 315)", () => {
  it("اسم المستخدم ↔ البريد في النطاق المحجوز", () => {
    expect(normalizeUsername(" Moath ")).toBe("moath");
    expect(staffEmail("Moath")).toBe("moath@staff.trustdrive.invalid");
    expect(usernameFromEmail("MOATH@staff.trustdrive.invalid")).toBe("moath");
    expect(usernameFromEmail("moath@example.com")).toBeNull();
    expect(usernameFromEmail(null)).toBeNull();
  });
});
