/**
 * شكل حقل السيارة قبل أول رسم (برومت v2.1، القسم 7 «قفزة التخطيط»): الخادم لا يعرف سيارة الزائر،
 * فيرسل المنتقي مفتوحاً «اختر سيارتك» ومعه هيكل شريحة مخفي. سكربت صغير يعمل قبل أول رسم (يُحقن
 * في <head> من layout.tsx مثل THEME_INIT_SCRIPT) فيضع على <html> سمة واحدة يختار منها CSS أيهما
 * يظهر حتى يكتمل الترطيب:
 *   data-vehicle="open"  — زائر بلا سيارة محفوظة: المنتقي المفتوح كما سيبقى بعد الترطيب
 *   data-vehicle="chip"  — زائر له سيارة: هيكل الشريحة بأبعادها، فلا يتحرك ما تحتها
 * بلا السمة — بلا JavaScript — لا يظهر الحقل أصلاً، كما كان قبل هذا الإصلاح.
 *
 * الإشارة: الشريحة تظهر حين تُحل مسودة الجلسة إلى سيارة، وإلا حين في كراجي سيارة. مسودة القائمة
 * يلزمها جدول السيارات لتُعرف مكتملة أم لا، فيسجّل useVehicleChoice شكلها بجانبها في تخزين الجلسة
 * (VEHICLE_SHAPE_KEY) والسكربت يقرأ العلامة فقط. وبلا علامة (جلسة جديدة، أو مسودة تشير لكراجي)
 * يكفي أن في كراجي سيارة. وخيارا الرابط يُقرآن حيث تقرؤهما الصفحات: ‎?vehicle=‎ لسيارة من كراجي
 * (القطع والحجز) شريحة، و‎?new=1‎ (القطع) منتقٍ مفتوح.
 */
import { GARAGE_STORAGE_KEY } from "./garage";

export const VEHICLE_SHAPE_KEY = "td-vehicle-shape";
export const VEHICLE_SHAPE_ATTR = "data-vehicle";

export type VehicleShape = "chip" | "open";

export const VEHICLE_SHAPE_INIT_SCRIPT = `(function(){var s="open";try{var f=null,g=[];try{f=window.sessionStorage.getItem("${VEHICLE_SHAPE_KEY}")}catch(e){}try{g=JSON.parse(window.localStorage.getItem("${GARAGE_STORAGE_KEY}")||"[]")}catch(e){}if(!Array.isArray(g))g=[];if(f==="chip"||f==="open")s=f;else if(g.length>0)s="chip";var p=location.pathname.replace(/\\/+$/,""),q=location.search;if(p==="/parts"||p==="/booking"){var m=/[?&]vehicle=([^&]+)/.exec(q);if(m){var id=decodeURIComponent(m[1].replace(/\\+/g," "));for(var i=0;i<g.length;i++)if(g[i]&&g[i].id===id)s="chip"}}if(p==="/parts"&&/[?&]new=1(&|$)/.test(q))s="open"}catch(e){}document.documentElement.setAttribute("${VEHICLE_SHAPE_ATTR}",s)})();`;

/**
 * يسجّل شكل مسودة الجلسة للتحميل القادم: "chip" حين تُحل إلى سيارة، و"open" حين ناقصة، وnull
 * (تُمسح العلامة) حين لا مسودة أو حين تشير لسيارة من كراجي فيُعرف الشكل من كراجي نفسه.
 */
export function recordDraftShape(shape: VehicleShape | null): void {
  if (typeof window === "undefined") return;
  try {
    const storage = window.sessionStorage;
    if (storage.getItem(VEHICLE_SHAPE_KEY) === shape) return;
    if (shape) storage.setItem(VEHICLE_SHAPE_KEY, shape);
    else storage.removeItem(VEHICLE_SHAPE_KEY);
  } catch {
    // تخزين الجلسة غير حرج: التحميل القادم يبدأ بالشكل المحسوب من كراجي
  }
}
