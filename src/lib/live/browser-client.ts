/**
 * عميل Supabase في المتصفح بجلسة المستخدم (كوكيز @supabase/ssr نفسها التي يكتبها الخادم)، للتحديث
 * الحي فقط (Realtime). الكتابات والقراءات تبقى في الخادم عبر المنفّذ. نسخة واحدة للصفحة.
 * بلا متغيرات Supabase العامة (التنفيذ المحلي) يرجع null، ويتحول التحديث الحي إلى استطلاع قصير.
 */
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

export function browserSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  // تُكتب صريحة ليضمّنها Next في حزمة المتصفح وقت البناء
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  client = url && key ? createBrowserClient(url, key) : null;
  return client;
}
