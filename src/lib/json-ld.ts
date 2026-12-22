/**
 * نص JSON-LD داخل <script>: محتواه من القاعدة (اسم العرض، بيانات المركز)، و«</script>» في أي حقل تغلق
 * العنصر وتفتح باب حقن سكربت في صفحة العميل. تُهرَّب «<» و«>» و«&» بصيغة ‎\uXXXX‎ فيبقى JSON نفسه لمن يقرؤه،
 * ومعها فاصلا السطر U+2028 وU+2029.
 */
const ESCAPES: Readonly<Record<string, string>> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

export function jsonLdHtml(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (c) => ESCAPES[c] ?? c);
}
