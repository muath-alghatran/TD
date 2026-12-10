/**
 * تسليم واتساب — بديل بوابة الدفع الوهمية. لا حساب/مفتاح API مطلوب:
 * رابط wa.me يفتح واتساب العميل برسالة جاهزة، هو يراجعها ويرسلها بنفسه.
 * ليس إرسالاً آلياً نيابة عن أحد — مجرد رابط مُعبّأ مسبقاً، كـ mailto:.
 */
import { SITE } from "@/data/site";

/** بصيغة دولية بلا علامة + (متطلّب wa.me) — من src/data/site.ts */
export const BUSINESS_WHATSAPP_NUMBER = SITE.whatsapp;

export function buildWhatsAppLink(message: string): string {
  return `https://wa.me/${BUSINESS_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/** رابط مشاركة بلا رقم — يختار العميل في واتساب لمن يرسل (مشاركة نموذج الشهادة مع مشترٍ أو صديق) */
export function buildWhatsAppShareLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * سطر الجيل في رسائل القطع (قاعدة 7). فارغ = لم يحدده العميل («لا أعرف» أو جيل بلا رمز)
 * فيُنبَّه المركز ليحدده من رقم الهيكل؛ undefined = لا سطر.
 */
export function generationLine(code: string | undefined): string | null {
  if (code === undefined) return null;
  return `الجيل: ${code || "يُحدَّد عند التأكيد من رقم الهيكل"}`;
}
