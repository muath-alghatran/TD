import type { DataTag } from "./tags";

export interface Reader<A extends unknown[], R> {
  (...args: A): Promise<R>;
  /** وسوم القراءة — ما يحدّثها revalidateTag بعد تعديل اللوحة */
  readonly tags: readonly DataTag[];
}

/** سجل كل دوال القراءة ووسومها — للاختبارات ولوحة المنجز */
export const READERS: { name: string; tags: readonly DataTag[] }[] = [];

/**
 * يعرّف دالة قراءة موسومة. الجسم يقرأ من src/lib/db/content، والتخزين المؤقت هناك: قراءات Supabase
 * العامة fetch موسوم بوسوم كل جدول (next: { tags, revalidate: 60 })، فتعديل اللوحة يحدّث الصفحات بـ
 * revalidateTag (src/lib/db/revalidate.ts). لا 'use cache' هنا لأن cacheComponents غير مفعّل في هذه الجولة
 * (الخطة §1). الوسوم المعلنة هنا للسجل والاختبار (READERS).
 */
export function defineReader<A extends unknown[], R>(
  name: string,
  tags: DataTag | readonly DataTag[],
  fn: (...args: A) => R | Promise<R>,
): Reader<A, R> {
  const list = (Array.isArray(tags) ? tags : [tags]) as readonly DataTag[];
  READERS.push({ name, tags: list });
  const reader = async (...args: A) => fn(...args);
  return Object.assign(reader, { tags: list });
}
