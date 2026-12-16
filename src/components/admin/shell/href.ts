/**
 * روابط اللوحة بمسار موحد (برومت v3.0 §3): اللوحة في src/app/admin، وعلى سطح الموقع أو محلياً
 * (site وboth) رابطها «/admin/orders». على سطح اللوحة (APP_SURFACE=admin) يعيد proxy كتابة «/orders»
 * إلى «/admin/orders»، فالرابط «/orders» بلا البادئة. دوال صافية هنا (تُختبر وتعمل في الخادم والمتصفح):
 *
 *   الخادم:   adminHref(path) من ./surface (يقرأ appSurface() من src/lib/db/driver.ts)
 *   المتصفح:  useAdminHref() من ./AdminHref (البادئة يمررها (panel)/layout.tsx من الخادم)
 *
 * تنبيه: usePathname يقرأ عنوان المتصفح لا وجهة إعادة الكتابة، ففي سطح اللوحة يرجع «/orders» وفي
 * غيره «/admin/orders». كل مقارنة بالمسار تمر أولاً على stripAdminBase.
 */
import type { AppSurface } from "@/lib/db/driver";

export type { AppSurface };

/** البادئة: فارغة على سطح اللوحة، و«/admin» على سطح الموقع ومحلياً */
export type AdminBase = "" | "/admin";

export const ADMIN_PREFIX = "/admin";

export function adminBaseFor(surface: AppSurface): AdminBase {
  return surface === "admin" ? "" : ADMIN_PREFIX;
}

/**
 * المسار داخل اللوحة من عنوان المتصفح: «/admin/orders» و«/orders» كلاهما «/orders»، و«/admin» و«/»
 * كلاهما «/». «/administrator» ليس تحت اللوحة فيبقى كما هو.
 */
export function stripAdminBase(pathname: string): string {
  if (!pathname) return "/";
  if (pathname === ADMIN_PREFIX) return "/";
  if (pathname.startsWith(`${ADMIN_PREFIX}/`)) return pathname.slice(ADMIN_PREFIX.length) || "/";
  return pathname;
}

/**
 * رابط داخل اللوحة من مسار نسبي لها: «/orders?view=new» ← «/admin/orders?view=new» (أو كما هو على سطح
 * اللوحة). يقبل المسار بلا «/» في أوله، ومساراً يبدأ بالبادئة نفسها فلا تتكرر، ويترك الروابط الخارجية.
 */
export function joinAdminHref(base: AdminBase, path: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith("//")) return path;
  const cut = path.search(/[?#]/);
  const rawPath = cut === -1 ? path : path.slice(0, cut);
  const tail = cut === -1 ? "" : path.slice(cut);
  const relative = stripAdminBase(rawPath === "" ? "/" : rawPath.startsWith("/") ? rawPath : `/${rawPath}`);
  if (!base) return `${relative}${tail}`;
  return relative === "/" ? `${base}${tail}` : `${base}${relative}${tail}`;
}

export function adminHrefFor(path: string, surface: AppSurface): string {
  return joinAdminHref(adminBaseFor(surface), path);
}
