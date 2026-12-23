/**
 * حالة القائمة الجانبية محفوظة على الجهاز في كوكي (لا localStorage)، فيقرؤها (panel)/layout.tsx في
 * الخادم ويرسم القائمة بحالتها من أول إطار بلا وميض ولا قفزة. بلا اختيار محفوظ («auto»): مفرودة من
 * 1024، ومطوية على الآيباد بالطول (768 إلى 1023)، والقرار هناك لـ CSS وحده.
 */
export const NAV_PREF_COOKIE = "td_adm_nav";

export type NavPref = "auto" | "collapsed" | "expanded";

export function parseNavPref(value: string | null | undefined): NavPref {
  return value === "collapsed" || value === "expanded" ? value : "auto";
}

/** نص الكوكي لـ document.cookie: سنة، للمسار كله (السطحان)، وبلا بيانات حساسة */
export function navPrefCookie(pref: Exclude<NavPref, "auto">): string {
  return `${NAV_PREF_COOKIE}=${pref}; path=/; max-age=31536000; samesite=lax`;
}
