import { describe, expect, it } from "vitest";
import { addressGaps, isSaudiMobile, isShortAddress, maskPhone, normalizePhone, normalizeShortAddress, parseShortAddress, phoneToInternational } from "./address";

describe("العنوان الوطني المختصر", () => {
  it("يطبّع الأرقام العربية ويكبّر الحروف ويزيل المسافات والشرطات", () => {
    expect(normalizeShortAddress("rrrd ٢٩٢٩")).toBe("RRRD2929");
    expect(normalizeShortAddress(" abcd-1234 ")).toBe("ABCD1234");
    expect(normalizeShortAddress("abcd ۱۲۳۴")).toBe("ABCD1234");
  });

  it("4 حروف لاتينية ثم 4 أرقام", () => {
    expect(isShortAddress("RRRD2929")).toBe(true);
    expect(isShortAddress("rrrd2929")).toBe(false); // لا يطبّع بنفسه
    expect(isShortAddress("RRR2929")).toBe(false);
    expect(isShortAddress("RRRD29290")).toBe(false);
    expect(isShortAddress("2929RRRD")).toBe(false);
  });

  it("يطبّع ثم يتحقق", () => {
    expect(parseShortAddress("rrrd ٢٩٢٩")).toBe("RRRD2929");
    expect(parseShortAddress("ررر2929")).toBeNull();
    expect(parseShortAddress("")).toBeNull();
  });
});

describe("الجوال", () => {
  it("يوحّد الصيغ إلى 05xxxxxxxx", () => {
    expect(normalizePhone("+966 55 123 4567")).toBe("0551234567");
    expect(normalizePhone("00966551234567")).toBe("0551234567");
    expect(normalizePhone("551234567")).toBe("0551234567");
    expect(normalizePhone("٠٥٥١٢٣٤٥٦٧")).toBe("0551234567");
    expect(isSaudiMobile("0551234567")).toBe(true);
    expect(isSaudiMobile("0451234567")).toBe(false);
    expect(phoneToInternational("0551234567")).toBe("966551234567");
  });

  it("الإخفاء الجزئي: آخر 3 أرقام", () => {
    expect(maskPhone("0551234567")).toBe("•••••••567");
    expect(maskPhone("055 123 4567")).toBe("•••••••567");
    expect(maskPhone("123")).toBe("•••");
  });
});

describe("نواقص العنوان", () => {
  const full = { recipient_name: "محمد", recipient_phone: "0551234567", city_id: "jazan", district: "الروضة", short_address: "jzna ١٢٣٤" };

  it("العنوان الكامل بلا نواقص", () => {
    expect(addressGaps(full)).toEqual([]);
  });

  it("الناقص وغير الصالح", () => {
    expect(addressGaps({ ...full, short_address: "123" })).toEqual(["short_address"]);
    expect(addressGaps({ ...full, recipient_phone: "123", district: " " })).toEqual(["recipient_phone", "district"]);
    expect(addressGaps(null)).toEqual(["recipient_name", "recipient_phone", "city_id", "district", "short_address"]);
  });
});
