import { describe, expect, it } from "vitest";
import { canSeeSection, roleLabel, visibleSections } from "./access";
import { activeSectionKey, ADMIN_SECTIONS, sectionByKey, splitTabs, type ShellStaff } from "./sections";
import { stripAdminBase } from "./href";

function staff(role: ShellStaff["role"], permissions: string[] = []): ShellStaff {
  return { id: "s1", username: "u", display_name: "موظف", role, permissions };
}

const keys = (s: ShellStaff | null) => visibleSections(s).map((x) => x.key);

describe("أقسام اللوحة بترتيب البرومت (§5.1)", () => {
  it("الأحد عشر بالترتيب، واللوحة التجريبية رابط ثانوي في الآخر", () => {
    expect(ADMIN_SECTIONS.filter((s) => !s.secondary).map((s) => s.label)).toEqual([
      "اليوم",
      "الطلبات",
      "المواعيد",
      "الشحن",
      "العملاء",
      "الأسعار",
      "الكتالوج",
      "المحتوى",
      "التقارير",
      "المستخدمون",
      "الإعدادات",
    ]);
    expect(ADMIN_SECTIONS.at(-1)?.key).toBe("legacy");
    expect(new Set(ADMIN_SECTIONS.map((s) => s.path)).size).toBe(ADMIN_SECTIONS.length);
  });

  it("الشريط السفلي: اليوم والطلبات والمواعيد، والباقي تحت «المزيد»", () => {
    const { tabs, more } = splitTabs(visibleSections(staff("leader")));
    expect(tabs.map((s) => s.key)).toEqual(["today", "orders", "appointments"]);
    expect(more[0].key).toBe("shipping");
    expect(more.at(-1)?.key).toBe("legacy");
  });
});

describe("من يرى أي قسم", () => {
  it("القائد يرى كل الأقسام", () => {
    expect(keys(staff("leader"))).toEqual(ADMIN_SECTIONS.map((s) => s.key));
  });

  it("مشرف بلا صلاحيات: اليوم والطلبات والمواعيد والعملاء فقط", () => {
    expect(keys(staff("supervisor"))).toEqual(["today", "orders", "appointments", "customers", "legacy"]);
  });

  it("الشحن بصلاحية ship أو approve", () => {
    expect(canSeeSection(staff("supervisor", ["ship"]), "shipping")).toBe(true);
    expect(canSeeSection(staff("supervisor", ["approve"]), "shipping")).toBe(true);
    expect(canSeeSection(staff("supervisor", ["confirm_payment"]), "shipping")).toBe(false);
  });

  it("التقارير والمحتوى والكتالوج كل واحد بصلاحيته", () => {
    expect(keys(staff("supervisor", ["reports"]))).toContain("reports");
    expect(keys(staff("supervisor", ["edit_content"]))).toContain("content");
    expect(keys(staff("supervisor", ["edit_catalog"]))).toContain("catalog");
    expect(keys(staff("supervisor", ["edit_catalog"]))).not.toContain("content");
    expect(keys(staff("supervisor", ["reports"]))).not.toContain("catalog");
  });

  it("الأسعار والمستخدمون والإعدادات للقائد وحده ولو وصلت مفاتيحها لمشرف", () => {
    const sneaky = staff("supervisor", ["prices", "users", "settings", "costs", "fees", "approve", "reports", "edit_content", "edit_catalog", "ship"]);
    for (const key of ["prices", "users", "settings"] as const) {
      expect(canSeeSection(sneaky, key)).toBe(false);
      expect(canSeeSection(staff("leader"), key)).toBe(true);
    }
  });

  it("المندوب يرى «اليوم» وحده (مهامه في المرحلة ب)", () => {
    expect(keys(staff("agent", ["approve", "ship", "reports"]))).toEqual(["today"]);
  });

  it("بلا جلسة أو بدور غير معروف لا شيء", () => {
    expect(keys(null)).toEqual([]);
    expect(visibleSections({ role: "owner" as ShellStaff["role"], permissions: [] })).toEqual([]);
  });

  it("أسماء الأدوار", () => {
    expect(roleLabel("leader")).toBe("القائد");
    expect(roleLabel("supervisor")).toBe("المشرف");
    expect(roleLabel("agent")).toBe("المندوب");
  });
});

describe("القسم النشط من عنوان المتصفح (usePathname) في السطحين", () => {
  const all = ADMIN_SECTIONS;
  const active = (browserPath: string) => activeSectionKey(stripAdminBase(browserPath), all);

  it("اليوم للجذر وحده", () => {
    expect(active("/admin")).toBe("today");
    expect(active("/admin/")).toBe("today");
    expect(active("/")).toBe("today");
  });

  it("القسم ومساراته الفرعية، بالبادئة وبدونها", () => {
    expect(active("/admin/orders")).toBe("orders");
    expect(active("/orders")).toBe("orders");
    expect(active("/admin/orders/9f1c")).toBe("orders");
    expect(active("/prices/parts?x=1")).toBe("prices");
    expect(active("/orders-archive")).toBeNull();
  });

  it("اللوحة التجريبية لا تُحسب «الطلبات»", () => {
    expect(active("/admin/legacy/orders")).toBe("legacy");
    expect(active("/legacy")).toBe("legacy");
  });

  it("قسم غير ظاهر للموظف لا يصير نشطاً", () => {
    expect(activeSectionKey("/prices", visibleSections(staff("supervisor")))).toBeNull();
  });

  it("sectionByKey يرمي للمفتاح المجهول", () => {
    expect(sectionByKey("orders").path).toBe("/orders");
    expect(() => sectionByKey("nope" as never)).toThrow();
  });
});
