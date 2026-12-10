import { describe, expect, it } from "vitest";
import { buildWhatsAppLink, buildWhatsAppShareLink } from "./whatsapp-checkout";

describe("روابط واتساب", () => {
  it("الطلب يذهب إلى رقم المركز، والمشاركة بلا رقم فيختار العميل لمن يرسل", () => {
    expect(buildWhatsAppLink("مرحبا").startsWith("https://wa.me/966")).toBe(true);
    const share = buildWhatsAppShareLink("نموذج الشهادة");
    expect(share.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(share.split("text=")[1])).toBe("نموذج الشهادة");
  });
});
