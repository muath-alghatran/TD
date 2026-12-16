/**
 * تحديث جلسة Supabase في proxy قبل عرض صفحات الجلسة (اللوحة وصفحات العميل التي تقرأ الجلسة):
 * رمز الدخول ينتهي كل ساعة، ومكوّنات الخادم لا تقدر تكتب الكوكي، فيُجدَّد هنا ويُكتب على الاستجابة
 * وعلى الطلب الممرَّر للصفحة معاً (نمط @supabase/ssr للـ middleware).
 *
 * عميل خاص بـ proxy لأن كوكيز proxy من الطلب والاستجابة لا من next/headers. خيارات الكوكي الافتراضية
 * في @supabase/ssr، وهي نفسها في serverClient (src/lib/db/supabase/clients.ts) فلا تتبدل خصائصها.
 */
import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { supabasePublicEnv } from "../driver";

/**
 * يجدّد الجلسة إن انتهى رمزها، ويعيد الاستجابة التي تبنيها make بترويسات الطلب المحدّثة.
 * بلا مشروع Supabase أو بلا كوكي دخول: الاستجابة كما هي بلا نداء شبكة.
 */
export async function refreshSupabaseSession(
  request: NextRequest,
  requestHeaders: Headers,
  make: (headers: Headers) => NextResponse,
): Promise<NextResponse> {
  const env = supabasePublicEnv();
  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
  if (!env || !hasAuthCookie) return make(requestHeaders);

  let response = make(requestHeaders);
  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // الصفحة تقرأ الرمز الجديد من ترويسة الطلب، والمتصفح من Set-Cookie
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        requestHeaders.set("cookie", request.cookies.toString());
        response = make(requestHeaders);
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });
  try {
    // يتحقق من الرمز ويجدّده إن انتهى؛ الصلاحية تُقرر في الصفحة (requireStaff) لا هنا
    await supabase.auth.getClaims();
  } catch (error) {
    console.error("[proxy] تعذّر تحديث جلسة Supabase", error instanceof Error ? error.message : error);
  }
  return response;
}
