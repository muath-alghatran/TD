import type { DataTag } from "./tags";

export interface Reader<A extends unknown[], R> {
  (...args: A): Promise<R>;
  /** وسوم القراءة — لـ revalidateTag حين تصير المصادر جداول Supabase */
  readonly tags: readonly DataTag[];
}

/** سجل كل دوال القراءة ووسومها — للاختبارات ولوحة المنجز */
export const READERS: { name: string; tags: readonly DataTag[] }[] = [];

/**
 * يعرّف دالة قراءة موسومة. الآن البيانات ملفات ثابتة في src/data/ والصفحات تُبنى ثابتة،
 * فلا تخزين مؤقت هنا. عند ربط Supabase يتغير هذا الجسم وحده إلى:
 *   async (...args) => { 'use cache'; cacheTag(...tags); return fn(...args) }
 * (بعد تفعيل cacheComponents) — والصفحات كما هي (docs/decisions.md، القرار ٤).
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
