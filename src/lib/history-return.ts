/*
 * آخر رجوع أو تقدّم في سجل المتصفح. ما يُركَّب بعده مباشرة رجع له العميل (من صفحة قطعة مثلاً)، فيبقى
 * موضع التمرير الذي يستعيده المتصفح: مخطط السيارة لا يسحب رسمه إلى الشاشة، وصفحة القطع لا تنزل
 * لنظامها المفتوح. وحين يركّب React الصفحة داخل حدث popstate نفسه (قبل هذا المستمع) يُسحب الرسم، ثم
 * يعيد المتصفح الموضع المحفوظ بعد الحدث: النتيجة واحدة.
 *
 * المستمع يُسجَّل مع أول استيراد لهذا الملف، ومن يستورده يكون في حزمة الصفحة الأولى (متجر القطع
 * وLazyDiagram)، فيعمل قبل أن يُحمَّل منطق المخطط نفسه.
 */
const RETURN_WINDOW_MS = 2000;
let traversedAt = Number.NEGATIVE_INFINITY;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    traversedAt = performance.now();
  });
}

/** هل رجع العميل أو تقدّم في السجل قبل لحظات؟ */
export function returnedJustNow(): boolean {
  return performance.now() - traversedAt < RETURN_WINDOW_MS;
}
