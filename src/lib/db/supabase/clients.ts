import "server-only";
/**
 * عملاء Supabase في الخادم (الخطة §8، والقرار 314):
 * - serverClient(): بجلسة المستخدم من الكوكيز (@supabase/ssr)، فتسري RLS على العميل والمشرف.
 * - publicClient(tags): بلا جلسة، وfetch موسوم (next: { tags, revalidate: 60 }) لقراءات المحتوى العام،
 *   فتعديل اللوحة يحدّثها بـ revalidateTag. بلا وسوم: بلا تخزين (صفحات الرمز والقراءات الحية).
 * - adminClient(): بالمفتاح السري SUPABASE_SECRET_KEY، للاستعمالات المحددة فقط (إنشاء حساب موظف،
 *   وإخراجه من كل الأجهزة). المفتاح لا يُطبع ولا يدخل رسالة خطأ ولا يصل المتصفح.
 */
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabasePublicEnv } from "../driver";

/** مدة تخزين قراءات المحتوى العام بالثواني (يتجدد الموقع خلالها إن لم يصله revalidateTag) */
export const PUBLIC_REVALIDATE_SECONDS = 60;

const AUTH_OFF = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } as const;

function requireEnv(): { url: string; publishableKey: string } {
  const env = supabasePublicEnv();
  if (!env) throw new Error("Supabase غير مربوط: NEXT_PUBLIC_SUPABASE_URL وNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY مطلوبان");
  return env;
}

/** fetch بلا تخزين — للجلسات والمفتاح السري والقراءات الحية */
export const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

/** fetch موسوم بتخزين Next: يُقرأ من التخزين حتى revalidateTag أو مرور المدة */
export function taggedFetch(tags: readonly string[], revalidate: number = PUBLIC_REVALIDATE_SECONDS): typeof fetch {
  const list = [...new Set(tags)];
  return (input, init) => fetch(input, { ...init, cache: "force-cache", next: { tags: list, revalidate } });
}

/** بجلسة المستخدم. كتابة الكوكيز تنجح في Server Action وRoute Handler، وفي مكوّن الخادم يجددها proxy */
export async function serverClient(): Promise<SupabaseClient> {
  const { url, publishableKey } = requireEnv();
  const store = await cookies();
  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // مكوّن خادم: الكوكيز للقراءة فقط، وproxy يجدد الجلسة في الطلب التالي
        }
      },
    },
    global: { fetch: noStoreFetch },
  });
}

const publicClients = new Map<string, SupabaseClient>();

/** بلا جلسة (دور anon). الوسوم تحدد تخزين القراءة، وبلاها لا تخزين */
export function publicClient(tags: readonly string[] = []): SupabaseClient {
  const { url, publishableKey } = requireEnv();
  const sorted = [...new Set(tags)].sort();
  const key = `${url}\u0000${sorted.join(",")}`;
  let client = publicClients.get(key);
  if (!client) {
    client = createClient(url, publishableKey, {
      auth: AUTH_OFF,
      global: { fetch: sorted.length > 0 ? taggedFetch(sorted) : noStoreFetch },
    });
    publicClients.set(key, client);
  }
  return client;
}

/** بالمفتاح السري (service_role): يتجاوز RLS — للاستعمالات المحددة في الخادم فقط */
export function adminClient(): SupabaseClient {
  const { url } = requireEnv();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) throw new Error("SUPABASE_SECRET_KEY غير موجود في بيئة الخادم");
  return createClient(url, secret, { auth: AUTH_OFF, global: { fetch: noStoreFetch } });
}
