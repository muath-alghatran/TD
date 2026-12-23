/**
 * قرار proxy لكل مسار حسب السطح (برومت v3.0 §3، وخطة v3.0 §1): دالة صافية بلا next ولا قاعدة،
 * يستعملها src/proxy.ts وتختبرها routes.test.ts.
 *
 * - admin: كل مسار ليس /admin ولا /_next ولا /api ولا ملفاً ثابتاً ولا صورة كتالوج عامة يُعاد كتابته إلى
 *   /admin<المسار> (الجذر / ← /admin، وصفحات العميل 404 لأنها تصير /admin/<صفحة> غير موجودة).
 * - site: كل /admin… يرجع 404.
 * - both (محلياً وفي الاختبارات): لا توجيه.
 *
 * وتحديث جلسة Supabase للمسارات التي تحتاج دخولاً فقط، فالصفحات الثابتة تبقى ثابتة بلا كوكي ولا
 * نداء شبكة.
 */
import type { AppSurface } from "../driver";
import { ADMIN_HOME } from "./constants";

export type Surface = AppSurface;

export type ProxyDecision =
  /** يمر كما هو. session: حدّث جلسة Supabase قبل العرض */
  | { type: "next"; session: boolean }
  /** إعادة كتابة داخلية (عنوان المتصفح لا يتغير) */
  | { type: "rewrite"; pathname: string; session: boolean }
  /** 404 بصفحة «غير موجودة» */
  | { type: "not_found" }
  /** robots.txt في سطح اللوحة: لا فهرسة لشيء */
  | { type: "robots_disallow" };

/** مسار يُعاد كتابته إليه فيعرض صفحة 404 للتطبيق: المجلدات التي تبدأ بـ _ لا تصير مسارات أبداً */
export const NOT_FOUND_REWRITE = "/_td/not-found";

/**
 * نظيره على سطح اللوحة: مسار تحت /admin بلا صفحة، فيلتقطه src/app/admin/[...rest] ويعرض 404 اللوحة وقت
 * الطلب (بلا شريط الموقع ولا روابطه). 404 الجذر ثابتة وتُبنى بلا معرفة السطح.
 */
export const ADMIN_NOT_FOUND_REWRITE = "/admin/_td/not-found";

/** صفحات العميل التي تقرأ الجلسة في الخادم: proxy يحدّث جلسة Supabase قبلها */
export const CUSTOMER_SESSION_PATHS = ["/login", "/orders", "/garage", "/cart", "/checkout", "/account"] as const;

function underPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isAdminPath(pathname: string): boolean {
  return underPrefix(pathname, ADMIN_HOME);
}

/** داخلي في Next أو Vercel (سكربتات القياس تحت /_vercel) أو مسار API: لا يُعاد كتابته ولا يُحجب */
export function isInternalPath(pathname: string): boolean {
  return underPrefix(pathname, "/_next") || underPrefix(pathname, "/_vercel") || underPrefix(pathname, "/api") || pathname.startsWith("/__");
}

/**
 * صورة كتالوج عامة من src/app/media/[id] (معرّف بلا امتداد): تُخدم في السطحين، لأن حقل الصورة في اللوحة يعرض
 * مصغّرتها من المسار نفسه الذي يحفظه («/media/<معرّف>»)، والمسار لا يخدم إلا حاوية الكتالوج العامة.
 */
export function isPublicMediaPath(pathname: string): boolean {
  return /^\/media\/[^/.]+$/.test(pathname);
}

/** مجلدات public (وما يُخدم منها ملفات): نفس القائمة في مطابق src/proxy.ts، واختبار المطابق يقارن الاثنين */
export const PUBLIC_DIRS = ["brand", "icons", "media", "samples", ".well-known"] as const;

/**
 * ملف ثابت فعلاً: آخر جزء في المسار فيه امتداد، وهو في جذر الموقع (favicon.ico، icon.png، robots.txt،
 * manifest.webmanifest) أو تحت مجلد من public. الامتداد وحده لا يكفي: «/admin/orders/TD-1.x» صفحة لا ملف،
 * وكانت تتخطى فصل السطحين لأن جزءها الأخير فيه نقطة.
 */
export function isStaticFile(pathname: string): boolean {
  const slash = pathname.lastIndexOf("/");
  if (!/\.[A-Za-z0-9]+$/.test(pathname.slice(slash + 1))) return false;
  return slash === 0 || PUBLIC_DIRS.some((dir) => pathname.startsWith(`/${dir}/`));
}

/** هل يحتاج المسار جلسة محدّثة قبل العرض؟ اللوحة كلها، وصفحات العميل التي تقرأ الجلسة */
export function needsSession(pathname: string): boolean {
  return isAdminPath(pathname) || CUSTOMER_SESSION_PATHS.some((p) => underPrefix(pathname, p));
}

/** «/» ← «/admin»، و«/orders/x» ← «/admin/orders/x»، وما تحت /admin كما هو */
export function toAdminPath(pathname: string): string {
  if (isAdminPath(pathname)) return pathname;
  const clean = pathname === "/" ? "" : pathname.replace(/\/+$/, "");
  return `${ADMIN_HOME}${clean}`;
}

/**
 * مسار الصفحة في اللوحة من عنوان المتصفح. usePathname يقرأ عنوان المتصفح لا وجهة إعادة الكتابة، ففي
 * سطح اللوحة «/orders» هي الصفحة «/admin/orders». لمكونات اللوحة التي تقارن المسار (التنقل النشط).
 */
export function adminRoutePath(browserPath: string): string {
  return toAdminPath(browserPath || "/");
}

export function routeRequest(pathname: string, surface: Surface): ProxyDecision {
  if (pathname === "/robots.txt" && surface === "admin") return { type: "robots_disallow" };
  // خريطة الموقع تُبنى وقت البناء بلا سطح، فنطاق اللوحة لا يعرضها
  if (pathname === "/sitemap.xml" && surface === "admin") return { type: "not_found" };
  if (isInternalPath(pathname) || isStaticFile(pathname)) return { type: "next", session: false };

  if (surface === "admin") {
    if (isAdminPath(pathname)) return { type: "next", session: true };
    if (isPublicMediaPath(pathname)) return { type: "next", session: false };
    return { type: "rewrite", pathname: toAdminPath(pathname), session: true };
  }
  if (surface === "site" && isAdminPath(pathname)) return { type: "not_found" };
  // site وboth: اللوحة في both تحت /admin بجلستها، وصفحات العميل حسب حاجتها
  return { type: "next", session: needsSession(pathname) };
}

/** نص robots.txt لسطح اللوحة */
export const ADMIN_ROBOTS_TXT = "User-agent: *\nDisallow: /\n";
