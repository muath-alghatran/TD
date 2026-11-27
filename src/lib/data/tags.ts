/**
 * وسوم دوال القراءة — كل دالة في src/lib/data/ تحمل وسماً واحداً على الأقل، فحين تُربط
 * لوحة التحكم الحقيقية (Supabase) يحدّث كل تعديل الصفحات المتأثرة فقط عبر revalidateTag:
 * تعديل سعر ← prices، إضافة سيارة ← vehicles، وهكذا.
 */
export const TAGS = {
  services: "services",
  offers: "offers",
  prices: "prices",
  vehicles: "vehicles",
  keys: "keys",
  content: "content",
} as const;

export type DataTag = (typeof TAGS)[keyof typeof TAGS];
