/**
 * proxy (اسم middleware في Next.js 16): السطح حسب APP_SURFACE، وتحديث جلسة Supabase لصفحات الجلسة.
 * القرار نفسه دالة صافية في src/lib/db/auth/routes.ts (مختبرة)، وهذا الملف يطبقه على الطلب.
 *
 * - admin: كل مسار ليس /admin ولا /_next ولا /api ولا ملفاً ثابتاً ولا صورة كتالوج عامة ← /admin<المسار> (إعادة كتابة،
 *   فعنوان المتصفح لا يتغير: usePathname يرجع «/orders» والصفحة «/admin/orders»)، وكل الاستجابات noindex.
 *   وما لا صفحة له تحت /admin (ومنه صفحات العميل) يلتقطه src/app/admin/[...rest] فيعرض 404 اللوحة.
 * - site: /admin… ← 404.
 * - both: لا توجيه.
 *
 * الحماية نفسها في كل صفحة ودالة (requireStaff وrequireCustomer وRLS)، لا هنا: proxy يوجّه ويجدّد فقط.
 * الصفحات الثابتة تمر بلا قراءة جلسة ولا نداء شبكة، فتبقى ثابتة.
 */
import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/db/auth/constants";
import { refreshSupabaseSession } from "@/lib/db/auth/proxy-session";
import { ADMIN_NOT_FOUND_REWRITE, ADMIN_ROBOTS_TXT, NOT_FOUND_REWRITE, routeRequest } from "@/lib/db/auth/routes";
import { appSurface, dbDriver } from "@/lib/db/driver";

const NOINDEX = "noindex, nofollow";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const surface = appSurface();
  const { pathname, search } = request.nextUrl;
  const decision = routeRequest(pathname, surface);

  if (decision.type === "robots_disallow") {
    return new NextResponse(ADMIN_ROBOTS_TXT, {
      headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": NOINDEX },
    });
  }

  if (decision.type === "not_found") {
    // سطح اللوحة: 404 اللوحة (وقت الطلب)، وغيره: 404 الموقع الثابتة
    const target = surface === "admin" ? ADMIN_NOT_FOUND_REWRITE : NOT_FOUND_REWRITE;
    const response = NextResponse.rewrite(new URL(target, request.url));
    response.headers.set("x-robots-tag", NOINDEX);
    return response;
  }

  const requestHeaders = new Headers(request.headers);
  if (decision.session) requestHeaders.set(PATH_HEADER, `${pathname}${search}`.slice(0, 1000));

  const make = (headers: Headers): NextResponse => {
    const response =
      decision.type === "rewrite"
        ? NextResponse.rewrite(new URL(`${decision.pathname}${search}`, request.url), { request: { headers } })
        : NextResponse.next({ request: { headers } });
    if (surface === "admin") response.headers.set("x-robots-tag", NOINDEX);
    return response;
  };

  if (decision.session && dbDriver() === "supabase") {
    return refreshSupabaseSession(request, requestHeaders, make);
  }
  return make(requestHeaders);
}

/**
 * كل الصفحات ما عدا ملفات Next الثابتة والصور وسكربتات Vercel وAPI والملفات الثابتة فعلاً: ملف بامتداد في جذر الموقع أو تحت
 * مجلد من public (القائمة نفسها PUBLIC_DIRS في routes.ts). مسار بامتداد في غير هذين صفحة («/admin/orders/TD-1.x»)
 * فيمر على proxy كغيره. وrobots.txt وsitemap.xml وحدهما من الملفات لسطح اللوحة (الأول يمنع، والثاني 404).
 * القيم حرفية لأن Next يقرؤها وقت البناء.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_vercel/|api/|[^/]*\\.[A-Za-z0-9]+$|(?:brand|icons|media|samples|\\.well-known)/.*\\.[A-Za-z0-9]+$).*)",
    "/robots.txt",
    "/sitemap.xml",
  ],
};
