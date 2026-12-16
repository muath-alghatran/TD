import { describe, expect, it } from "vitest";
import { formatDocumentNumber, formatRequestCode, isToken, normalizeRequestCode, parseRequestCode, randomToken } from "./codes";

describe("رمز الطلب من العدّاد", () => {
  it("«TD-» ثم 5 أرقام فأكثر", () => {
    expect(formatRequestCode(1)).toBe("TD-00001");
    expect(formatRequestCode(24817)).toBe("TD-24817");
    expect(formatRequestCode(123456)).toBe("TD-123456");
  });

  it("يرفض قيمة عدّاد غير صالحة", () => {
    expect(() => formatRequestCode(0)).toThrow(RangeError);
    expect(() => formatRequestCode(1.5)).toThrow(RangeError);
    expect(() => formatRequestCode(-3)).toThrow(RangeError);
  });

  it("1000 قيمة متتالية بلا رمز مكرر", () => {
    const codes = Array.from({ length: 1000 }, (_, i) => formatRequestCode(i + 1));
    expect(new Set(codes).size).toBe(1000);
  });

  it("يقرأ ما يكتبه المشرف في البحث", () => {
    expect(parseRequestCode("TD-00042")).toBe(42);
    expect(parseRequestCode(" td 42 ")).toBe(42);
    expect(parseRequestCode("TD٢٤٨١٧")).toBe(24817);
    expect(parseRequestCode("0551234567")).toBeNull();
    expect(parseRequestCode("TD-K-00042")).toBeNull();
    expect(parseRequestCode("TD-0")).toBeNull();
    expect(normalizeRequestCode("td-42")).toBe("TD-00042");
    expect(normalizeRequestCode("طلب")).toBeNull();
  });
});

describe("رقم وثيقة الصيانة", () => {
  it("«TD-K-» ثم رقم الطلب", () => {
    expect(formatDocumentNumber("TD-24817")).toBe("TD-K-24817");
    expect(formatDocumentNumber("TD-00042")).toBe("TD-K-00042");
    expect(formatDocumentNumber(42)).toBe("TD-K-00042");
    expect(() => formatDocumentNumber("بلا رقم")).toThrow(RangeError);
  });
});

describe("الرمز العشوائي للروابط العامة", () => {
  it("32 حرفاً base64url افتراضياً، وطوله حسب البايتات", () => {
    const token = randomToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(randomToken(32)).toHaveLength(43);
    expect(randomToken(16)).toHaveLength(22);
    expect(randomToken(4)).toHaveLength(22); // الحد الأدنى 16 بايتاً
  });

  it("لا يتكرر", () => {
    const tokens = new Set(Array.from({ length: 500 }, () => randomToken()));
    expect(tokens.size).toBe(500);
  });

  it("شكل الرمز في المسار: base64url والرموز السداسية القديمة", () => {
    expect(isToken(randomToken())).toBe(true);
    expect(isToken("0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isToken("short")).toBe(false);
    expect(isToken("../../etc/passwd-aaaaaaaaaaaaaaaa")).toBe(false);
  });
});
