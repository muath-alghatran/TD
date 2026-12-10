import { describe, expect, it } from "vitest";
import { groupVin, isCompleteVin } from "./vin";

describe("groupVin", () => {
  it("يجمّع الرقم الكامل 3 · 6 · 8", () => {
    expect(groupVin("JTMHV05J804123456")).toBe("JTM HV05J8 04123456");
  });

  it("يجمّع الرقم الناقص بما كُتب منه", () => {
    expect(groupVin("JTMHV")).toBe("JTM HV");
    expect(groupVin("JT")).toBe("JT");
    expect(groupVin("")).toBe("");
  });
});

describe("isCompleteVin", () => {
  it("17 خانة من الأحرف والأرقام المسموحة", () => {
    expect(isCompleteVin("JTMHV05J804123456")).toBe(true);
  });

  it("يرفض الناقص والزائد وأحرف I وO وQ والأحرف الصغيرة", () => {
    expect(isCompleteVin("JTMHV05J80412345")).toBe(false);
    expect(isCompleteVin("JTMHV05J8041234567")).toBe(false);
    expect(isCompleteVin("1HGCV1F3OLA123456")).toBe(false);
    expect(isCompleteVin("jtmhv05j804123456")).toBe(false);
    expect(isCompleteVin("")).toBe(false);
  });
});
