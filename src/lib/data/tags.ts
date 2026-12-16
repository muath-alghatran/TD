/**
 * وسوم دوال القراءة — كل دالة في src/lib/data/ تحمل وسماً واحداً على الأقل، وكل جدول محتوى وسمه في
 * src/lib/db/content/tables.ts، فيحدّث كل تعديل من اللوحة الصفحات المتأثرة فقط عبر revalidateTag:
 * تعديل سعر ← prices، إضافة سيارة ← vehicles، الدوام والإعدادات ← settings، المدن والرسوم ← shipping،
 * السياسات ← policies، وهكذا. آمن لمكوّنات العميل.
 */
export const TAGS = {
  services: "services",
  offers: "offers",
  prices: "prices",
  vehicles: "vehicles",
  keys: "keys",
  content: "content",
  settings: "settings",
  shipping: "shipping",
  policies: "policies",
} as const;

export type DataTag = (typeof TAGS)[keyof typeof TAGS];

export const ALL_TAGS: readonly DataTag[] = Object.values(TAGS);

export function isDataTag(value: unknown): value is DataTag {
  return typeof value === "string" && (ALL_TAGS as readonly string[]).includes(value);
}
