/**
 * علامة «عنده طلبات» على الجهاز (برومت v3.0 §4.6.1): بطاقة «طلباتي» في الرئيسية تظهر لمن عنده طلب فقط،
 * والرئيسية صفحة ثابتة لا تعرف العميل. فالخادم يضع كوكي بلا بيانات (td-orders=1) عند أول طلب ويحذفها حين
 * لا يبقى للعميل طلب، وسكربت صغير قبل رسم البطاقة يضع data-orders على <html> إن وُجدت مع علامة الدخول
 * (td-auth)، فيحجز CSS مكان البطاقة قبل الرسم ولا يقفز التخطيط بعد الترطيب. بدون JavaScript لا تظهر.
 * آمن للمتصفح والخادم.
 */
import { AUTH_HINT_COOKIE } from "@/lib/db/auth/constants";

export const ORDERS_HINT_COOKIE = "td-orders";
/** السمة على <html>: "1" تظهر بطاقة «طلباتي» */
export const ORDERS_HINT_ATTR = "data-orders";

/** مدة الكوكي مثل علامة الدخول */
export const ORDERS_HINT_MAX_AGE = 400 * 24 * 60 * 60;

/**
 * يُكتب في الصفحة قبل بطاقة «طلباتي» مباشرة: يقرأ الكوكيين ويضع السمة قبل أن يُرسم ما بعده. العلامتان
 * معاً، فالخارج من حسابه (تُحذف td-auth عند الخروج) لا يرى البطاقة.
 */
export const ORDERS_HINT_SCRIPT = `(function(){try{var c=document.cookie,a=/(?:^|; )${AUTH_HINT_COOKIE}=1(?:;|$)/.test(c),o=/(?:^|; )${ORDERS_HINT_COOKIE}=1(?:;|$)/.test(c);if(a&&o)document.documentElement.setAttribute("${ORDERS_HINT_ATTR}","1");else document.documentElement.removeAttribute("${ORDERS_HINT_ATTR}")}catch(e){}})();`;

/** بعد معرفة الحقيقة من الخادم: السمة تتبعها (والكوكي يكتبه الخادم) */
export function setOrdersHint(has: boolean): void {
  try {
    if (has) document.documentElement.setAttribute(ORDERS_HINT_ATTR, "1");
    else document.documentElement.removeAttribute(ORDERS_HINT_ATTR);
  } catch {
    // بلا DOM (الخادم): لا شيء
  }
}
