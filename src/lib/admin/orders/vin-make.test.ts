import { describe, expect, it } from "vitest";
import { VEHICLES } from "@/data/vehicles";
import { vinMake, vinMakeConflict, WMI_MAKES } from "./vin-make";

const HONDA_VIN = "1HGCV1F30LA123456";

describe("vinMakeConflict (القرار 270، والملحق ب 16.3)", () => {
  it("ينبّه حين يشير رقم الهيكل إلى ماركة غير ماركة سيارة الطلب", () => {
    expect(vinMakeConflict(HONDA_VIN, "تويوتا")).toBe("هوندا");
  });

  it("لا ينبّه حين تطابق الماركة", () => {
    expect(vinMakeConflict(HONDA_VIN, "هوندا")).toBeNull();
    expect(vinMakeConflict(HONDA_VIN.toLowerCase(), " هوندا ")).toBeNull();
  });

  it("لا ينبّه لرمز مصنّع غير موجود في الجدول", () => {
    expect(vinMakeConflict("ZZZCV1F30LA123456", "تويوتا")).toBeNull();
  });

  it("لا ينبّه لرقم ناقص أو فيه حرف غير مسموح", () => {
    expect(vinMakeConflict("1HGCV1F30", "تويوتا")).toBeNull();
    expect(vinMakeConflict("1HGCV1F3OLA123456", "تويوتا")).toBeNull();
  });

  it("لا يقارن السنة: رمز سنة يخالف الاختيار لا يُطلق تنبيهاً", () => {
    // الخانة العاشرة «A» = 2010، والعميل يملك هوندا 2022: لا تنبيه
    expect(vinMakeConflict("1HGCV1F30AA123456", "هوندا")).toBeNull();
  });

  it("بلا ماركة (سيارة كُتبت كتابة حرة) لا تنبيه", () => {
    expect(vinMakeConflict(HONDA_VIN, null)).toBeNull();
    expect(vinMakeConflict(HONDA_VIN, "  ")).toBeNull();
  });

  it("العلامة الشقيقة التي تحمل الرمز نفسه لا تُنبَّه: لكزس برمز تويوتا المشترك، وشفروليه برمز نيسان", () => {
    expect(vinMake("5TDKK3DC5BS123456")?.make).toBe("تويوتا");
    expect(vinMakeConflict("5TDKK3DC5BS123456", "لكزس")).toBeNull();
    expect(vinMakeConflict("JTEBU5JR5K5123456", "لكزس")).toBeNull();
    expect(vinMakeConflict("3N6CM0KN5HK123456", "شفروليه")).toBeNull();
    // والرمز الخاص بتويوتا وحدها ينبّه للكزس
    expect(vinMakeConflict("JTMHV05J804123456", "لكزس")).toBe("تويوتا");
  });

  it("اسم «جمس» القديم يطابق «جي إم سي» في الكتالوج", () => {
    expect(vinMakeConflict("1GKS2CKJ2LR123456", "جمس")).toBeNull();
    expect(vinMakeConflict("1GKS2CKJ2LR123456", "جي إم سي")).toBeNull();
    expect(vinMakeConflict("1GKS2CKJ2LR123456", "شفروليه")).toBe("جي إم سي");
  });
});

describe("الماركات الست في جدول الرمز", () => {
  it.each([
    ["JTMHV05J804123456", "تويوتا"],
    ["JN8AY2NY5J9123456", "نيسان"],
    ["KMHD841CAMU123456", "هيونداي"],
    ["1HGCV1F30LA123456", "هوندا"],
    ["1FTFW1E50MFA12345", "فورد"],
    ["1GKS2CKJ2LR123456", "جي إم سي"],
  ])("%s ← %s", (vin, make) => {
    expect(vinMake(vin)?.make).toBe(make);
  });

  it("لكزس ليست تويوتا (JT6 وJT8 وJTH رموز لكزس في vPIC)", () => {
    expect(vinMake("JT6HF10U3X0123456")).toBeNull();
    expect(vinMake("JTHBK1GG5D2123456")).toBeNull();
  });

  it("لا يرفض رقماً بخانة تحقق (الخانة 9) غير مطابقة", () => {
    expect(vinMake("1HGCV1F3XLA123456")?.make).toBe("هوندا");
  });

  it("أسماء الماركات كما في كتالوج السيارات، فالمقارنة بماركة سيارة الطلب تصح", () => {
    const brands = new Set(VEHICLES.map((v) => v.brand_ar));
    for (const make of WMI_MAKES) expect(brands.has(make), make).toBe(true);
  });
});
