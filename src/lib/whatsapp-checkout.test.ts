import { describe, expect, it } from "vitest";
import { buildWhatsAppLink, buildWhatsAppShareLink, generationLine } from "./whatsapp-checkout";

describe("سطر الجيل في رسائل القطع (قاعدة 7)", () => {
  it("يحمل رمز الجيل حين يُعرف — يحتاجه المركز لتأكيد التوافق", () => {
    expect(generationLine("XV70")).toBe("الجيل: XV70");
  });

  it("حين لم يحدده العميل يُنبَّه المركز ليحدده من رقم الهيكل", () => {
    expect(generationLine("")).toBe("الجيل: يُحدَّد عند التأكيد من رقم الهيكل");
  });

  it("بلا سطر جيل حين لا يمرره المتصل", () => {
    expect(generationLine(undefined)).toBeNull();
  });
});

describe("روابط واتساب", () => {
  it("الطلب يذهب إلى رقم المركز، والمشاركة بلا رقم فيختار العميل لمن يرسل", () => {
    expect(buildWhatsAppLink("مرحبا").startsWith("https://wa.me/966")).toBe(true);
    const share = buildWhatsAppShareLink("نموذج الشهادة");
    expect(share.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(share.split("text=")[1])).toBe("نموذج الشهادة");
  });
});
