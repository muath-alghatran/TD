import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * صورة العرض الحقيقية إن وُجدت في public/media/tasfiya/<slug>.webp — يُفحص وقت بناء الصفحة
 * على الخادم فقط، وغيابها يعني الرسمة البديلة لنوع الهيكل.
 */
export function tasfiyaPhoto(slug: string): string | null {
  const rel = `/media/tasfiya/${slug}.webp`;
  return existsSync(path.join(process.cwd(), "public", rel)) ? rel : null;
}
