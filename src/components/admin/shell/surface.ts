/**
 * السطح على الخادم: روابط اللوحة في مكونات الخادم وصفحاتها. في مكوّن عميل استعمل useAdminHref()
 * (./AdminHref)، لأن APP_SURFACE لا يصل للمتصفح.
 *
 *   adminHref("/orders")  ← «/admin/orders» على سطح الموقع ومحلياً، و«/orders» على سطح اللوحة
 */
import { appSurface } from "@/lib/db/driver";
import { adminBaseFor, adminHrefFor, type AdminBase } from "./href";

export function adminBase(): AdminBase {
  return adminBaseFor(appSurface());
}

export function adminHref(path: string): string {
  return adminHrefFor(path, appSurface());
}
