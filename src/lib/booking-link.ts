/**
 * رابط الحجز المسبق: ‎/booking?service=<slug>&note=<نص>‎. باني واحد لكل من يفتح الحجز وخدمته مختارة
 * وسببه مكتوب: الأعراض ولمبات الطبلون (src/lib/data/symptoms.ts) وزر «احجز فحص لهذي المنطقة» في
 * مخطط السيارة (src/lib/diagram/zone-parts.ts). صفحة الحجز تقرؤه بـparseBookingPrefill
 * (src/lib/request-services.ts): الخدمة تُختار، والنص ينزل في خانة الملاحظات.
 */
export function bookingHref(serviceSlug: string, note: string): string {
  return `/booking?service=${encodeURIComponent(serviceSlug)}&note=${encodeURIComponent(note)}`;
}
