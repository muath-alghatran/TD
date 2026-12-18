import { describe, expect, it } from "vitest";
import { buildSearchQuery, classifyQuery, intentHint, searchSections, sourceAccepts } from "./search";
import { ADMIN_SECTIONS } from "./sections";

describe("تصنيف نص البحث", () => {
  it("رمز الطلب بصيغته الموحدة، بأي كتابة", () => {
    expect(classifyQuery("TD-00042")).toEqual({ kind: "order_code", code: "TD-00042" });
    expect(classifyQuery("td 42")).toEqual({ kind: "order_code", code: "TD-00042" });
    expect(classifyQuery(" TD-٤٢ ")).toEqual({ kind: "order_code", code: "TD-00042" });
    expect(classifyQuery("td123456")).toEqual({ kind: "order_code", code: "TD-123456" });
  });

  it("الجوال السعودي بصيغة 05", () => {
    expect(classifyQuery("0551234567")).toEqual({ kind: "phone", phone: "0551234567" });
    expect(classifyQuery("+966 55 123 4567")).toEqual({ kind: "phone", phone: "0551234567" });
    expect(classifyQuery("٠٥٥١٢٣٤٥٦٧")).toEqual({ kind: "phone", phone: "0551234567" });
    expect(classifyQuery("551234567")).toEqual({ kind: "phone", phone: "0551234567" });
  });

  it("أرقام ليست جوالاً كاملاً", () => {
    expect(classifyQuery("4567")).toEqual({ kind: "digits", digits: "4567" });
    expect(classifyQuery("123456789012")).toEqual({ kind: "digits", digits: "123456789012" });
  });

  it("رقم تتبع أو رقم قطعة: كلمة لاتينية فيها أرقام", () => {
    expect(classifyQuery("smsa1234567")).toEqual({ kind: "code", code: "SMSA1234567" });
    expect(classifyQuery("27060-0V010")).toEqual({ kind: "code", code: "27060-0V010" });
    expect(classifyQuery("ab12")).toEqual({ kind: "text", text: "ab12" });
  });

  it("الكلمات مطبَّعة للبحث", () => {
    expect(classifyQuery("دينمو كامري")).toEqual({ kind: "text", text: "دينمو كامري" });
    expect(classifyQuery("إضاءة")).toEqual({ kind: "text", text: "اضاه" });
    expect(classifyQuery("   ")).toEqual({ kind: "text", text: "" });
  });

  it("الاستعلام كاملاً، ووصف نوعه للموظف", () => {
    const q = buildSearchQuery("  TD-7 ");
    expect(q).toEqual({ text: "TD-7", normalized: "td 7", intent: { kind: "order_code", code: "TD-00007" } });
    expect(intentHint(q.intent)).toBe("رمز طلب: TD-00007");
    expect(intentHint(classifyQuery("دينمو"))).toBeNull();
  });
});

describe("مزوّد الأقسام الأولي", () => {
  const search = (text: string) => searchSections(buildSearchQuery(text), ADMIN_SECTIONS).map((r) => r.title);

  it("بلا نص: كل الأقسام بترتيبها، والرابط مسار القسم داخل اللوحة", () => {
    const all = searchSections(buildSearchQuery(""), ADMIN_SECTIONS);
    expect(all).toHaveLength(ADMIN_SECTIONS.length);
    expect(all[1]).toMatchObject({ id: "section:orders", title: "الطلبات", href: "/orders", icon: "clipboardList" });
  });

  it("بالاسم مع «ال» وبدونها، وبالكلمات الإضافية والوصف", () => {
    expect(search("الطلبات")[0]).toBe("الطلبات");
    expect(search("طلبات")[0]).toBe("الطلبات");
    expect(search("سعر")[0]).toBe("الأسعار");
    expect(search("دوام")).toEqual(["الإعدادات"]);
    expect(search("صلاحيات")).toEqual(["المستخدمون"]);
    expect(search("شحنة")[0]).toBe("الشحن");
  });

  it("كل الكلمات لازمة، والنص الذي لا يطابق شيئاً بلا نتائج", () => {
    expect(search("مواعيد زرقاء")).toEqual([]);
    expect(search("TD-00042")).toEqual([]);
  });

  it("المصدر يُنادى بعد أقل عدد أحرف ولأنواعه فقط", () => {
    expect(sourceAccepts({}, buildSearchQuery("ت"))).toBe(false);
    expect(sourceAccepts({}, buildSearchQuery("تو"))).toBe(true);
    expect(sourceAccepts({ intents: ["order_code", "phone"] }, buildSearchQuery("TD-1"))).toBe(true);
    expect(sourceAccepts({ intents: ["order_code", "phone"] }, buildSearchQuery("دينمو"))).toBe(false);
    expect(sourceAccepts({ minLength: 4 }, buildSearchQuery("TD1"))).toBe(false);
  });
});
