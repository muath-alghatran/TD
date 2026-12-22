/**
 * مسار الرجوع بعد دخول العميل (‎/login?next=‎): مسار داخلي في الموقع نفسه فقط، وغيره يرجع «طلباتي».
 *
 * المتصفح يحذف محارف التحكم (tab وسطر جديد) من الرابط قبل تحليله، فالقيمة «/‹tab›/موقع» تبدأ بشرطة
 * واحدة في الفحص ثم تصير «//موقع» (رابطاً خارجياً) عند الانتقال. لذلك تُرفض كل قيمة فيها محرف تحكم أو
 * مسافة أو شرطة معكوسة، ثم تُحلَّل القيمة كما يحللها المتصفح ويُتحقق أن أصلها لم يتغير.
 */
const ORIGIN = "https://td.invalid";
const FALLBACK = "/orders";

export function safeNext(next: string | undefined | null): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 500) return FALLBACK;
  if (!next.startsWith("/") || next.startsWith("//")) return FALLBACK;
  // U+0000–U+0020 (ومنها tab والسطر الجديد والمسافة) وU+007F والشرطة المعكوسة
  if (/[\u0000-\u0020\u007f\\]/.test(next)) return FALLBACK;
  let url: URL;
  try {
    url = new URL(next, ORIGIN);
  } catch {
    return FALLBACK;
  }
  if (url.origin !== ORIGIN) return FALLBACK;
  if (url.pathname === "/login" || url.pathname.startsWith("/login/")) return FALLBACK;
  return `${url.pathname}${url.search}${url.hash}`;
}
