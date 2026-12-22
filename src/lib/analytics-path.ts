/**
 * حذف الرموز من مسارات الصفحات قبل إرسالها إلى Vercel Web Analytics وSpeed Insights (برومت v3.0 §4.7
 * والملحق ب 12): رمز الفاتورة والتحقق والتقييم ومعرّف الطلب مفاتيح وصول لا تُرسَل ولو في الرابط.
 * دالة صافية: تقبل رابطاً كاملاً أو مساراً وترجع النمط نفسه بالقسم الحساس مستبدلاً بـ«:token» أو «:id»،
 * وبلا استعلام ولا جزء.
 */

const TOKEN_PREFIXES = ["invoice", "verify", "review"] as const;

/** «/orders/<id>» وما تحته («/orders/<id>/document») — وصفحة «/orders» نفسها بلا معرّف تبقى */
const ORDER_PREFIX = "orders";

function scrubPath(path: string): string {
  const parts = path.split("/");
  // parts[0] فارغ لأن المسار يبدأ بـ«/»
  const first = parts[1];
  if (parts.length > 2 && parts[2] !== "") {
    if ((TOKEN_PREFIXES as readonly string[]).includes(first)) parts[2] = ":token";
    else if (first === ORDER_PREFIX) parts[2] = ":id";
  }
  return parts.join("/");
}

/**
 * يحذف الرمز أو المعرّف من الرابط أو المسار، ويحذف الاستعلام والجزء كلهما: القياس يحتاج المسار وحده،
 * والاستعلام يحمل ما لا يُرسل (‎/login?next=/invoice/<رمز>‎، ونص البحث، وبيانات الحجز المسبق).
 */
export function scrubAnalyticsUrl(url: string): string {
  const match = /^([a-z][a-z0-9+.-]*:\/\/[^/?#]*)?([^?#]*)([?#].*)?$/i.exec(url);
  if (!match) return url;
  const [, origin = "", path = ""] = match;
  return `${origin}${scrubPath(path)}`;
}

/** لـbeforeSend في Analytics وSpeedInsights: يبدّل رابط الحدث ويُبقي بقية حقوله */
export function scrubAnalyticsEvent<T extends { url: string }>(event: T): T {
  return { ...event, url: scrubAnalyticsUrl(event.url) };
}
