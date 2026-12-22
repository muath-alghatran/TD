/** قاعدة العرض العام لوسائط الكتالوج (src/lib/media/public.ts): ثوابت بلا اعتماد على الخادم */

/** الحاوية الوحيدة التي تُخدم من /media */
export const PUBLIC_MEDIA_BUCKET = "catalog";

/** تخزين استجابة المسار: أقصر من عمر الرابط الموقّع، وقصير لأن استبدال الملف يبقي المعرّف نفسه */
export const PUBLIC_MEDIA_CACHE_SECONDS = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isMediaId(value: string): boolean {
  return UUID.test(value);
}

/** القيمة المحفوظة في حقول الصور بالكتالوج لصورة من المكتبة */
export function mediaPath(id: string): string {
  return `/media/${id}`;
}

/** معرّف الصورة من قيمة حقل مثل «/media/<id>»، أو null لأي قيمة أخرى */
export function mediaIdOf(value: string): string | null {
  const m = /^\/media\/([^/?#]+)$/.exec(value.trim());
  return m && isMediaId(m[1]) ? m[1] : null;
}
