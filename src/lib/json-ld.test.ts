import { describe, expect, it } from "vitest";
import { jsonLdHtml } from "./json-ld";

describe("نص JSON-LD داخل script", () => {
  it("لا يخرج «</script>» ولا أي وسم من قيمة حقل", () => {
    const html = jsonLdHtml({ name: "عرض </script><script>alert(1)</script>", note: "a & b > c" });
    expect(html).not.toContain("<");
    expect(html).not.toContain(">");
    expect(html).not.toContain("&");
    expect(html).toContain("\\u003c/script\\u003e");
  });

  it("يبقى JSON نفسه بعد القراءة", () => {
    const value = { "@type": "AutoRepair", name: "ترست درايف <TD> & co", lines: ["a\u2028b", "c\u2029d"], n: 5 };
    expect(JSON.parse(jsonLdHtml(value))).toEqual(value);
  });

  it("النص العادي لا يتغير", () => {
    expect(jsonLdHtml({ name: "مركز ترست درايف لصيانة السيارات" })).toBe('{"name":"مركز ترست درايف لصيانة السيارات"}');
  });
});
