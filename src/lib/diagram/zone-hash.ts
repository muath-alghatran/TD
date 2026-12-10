/**
 * شكل رابط نقطة المخطط داخل الصفحة (‎#dg-z7‎) بلا أي جدول: يستورده LazyDiagram ومتجر القطع في حزمة
 * الصفحة الأولى ليعرفا أن الرابط يطلب نقطة، من غير أن يسحبا معهما جداول المخطط ومنطقه. المطابقة مع
 * النقاط الفعلية في zone-parts.ts (zoneAnchor و zoneFromHash)، واختبار الوحدة يثبت أن الاثنين متفقان.
 */
export const ZONE_ANCHOR_PREFIX = "dg-";

const ZONE_HASH = new RegExp("^#?" + ZONE_ANCHOR_PREFIX + "z\\d+$");

/** هل جزء الرابط بعد # على شكل رابط نقطة؟ فحص شكل فقط: النقطة نفسها يتحقق منها المخطط */
export function looksLikeZoneHash(hash: string): boolean {
  return ZONE_HASH.test(hash);
}
