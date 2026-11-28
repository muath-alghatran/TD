/**
 * الوضع الفاتح/الداكن. الافتراضي يتبع إعداد الجهاز (prefers-color-scheme في globals.css)،
 * واختيار المستخدم الصريح يُحفظ محلياً ويُطبَّق كسمة data-theme على <html>.
 */
export const THEME_STORAGE_KEY = "td-theme";
export const THEME_CHANGE_EVENT = "td-theme-change";

export type Theme = "light" | "dark";

/** لون شريط المتصفح = أرضية الصفحة (--bg في globals.css) لكل وضع */
export const THEME_COLORS: Record<Theme, string> = { light: "#f2f2f3", dark: "#0f1822" };
const THEME_COLOR_META_ID = "td-theme-color";

/**
 * يعمل قبل أول رسم (يُحقن في <head> من layout.tsx) لتفادي وميض الوضع الخاطئ. ومع الاختيار الصريح
 * يضع وسم theme-color بلا media في أول <head>، فيغلب وسمَي إعداد الجهاز ويتبع شريط المتصفح الاختيار.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="dark"||t==="light"){document.documentElement.setAttribute("data-theme",t);var m=document.createElement("meta");m.id="${THEME_COLOR_META_ID}";m.name="theme-color";m.content=t==="dark"?"${THEME_COLORS.dark}":"${THEME_COLORS.light}";document.head.insertBefore(m,document.head.firstChild)}}catch(e){}})();`;

/** لون شريط المتصفح يتبع الاختيار الصريح (لا إعداد الجهاز) */
function syncThemeColor(theme: Theme): void {
  let meta = document.getElementById(THEME_COLOR_META_ID) as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement("meta");
    meta.id = THEME_COLOR_META_ID;
    meta.name = "theme-color";
    document.head.insertBefore(meta, document.head.firstChild);
  }
  meta.content = THEME_COLORS[theme];
}

export function currentTheme(): Theme {
  const explicit = document.documentElement.getAttribute("data-theme");
  if (explicit === "dark" || explicit === "light") return explicit;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  syncThemeColor(theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // التخزين غير متاح (تصفح خاص) — يبقى الاختيار لهذه الجلسة فقط
  }
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}
