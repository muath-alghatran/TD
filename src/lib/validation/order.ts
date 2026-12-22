/**
 * مخططات zod للسلة وإتمام الطلب (برومت v3.0 §4.3، ومواصفة الشحن 5.2 مع الملحقين أ وب). كل Server Action
 * تتحقق من مدخلاتها هنا أولاً، والمتصفح يستعمل المخططات نفسها للأخطاء بجانب حقولها. بلا server-only.
 *
 * - البند: قطعة منشورة بجودتها وكميتها (1 إلى 20) وسيارتها، والسعر لا يُرسل أبداً: الخادم يعيد حسابه.
 * - العنوان: المستلم وجواله (05 ثم 8 أرقام)، والحي، والعنوان المختصر بعد تطبيعه (4 حروف لاتينية ثم 4
 *   أرقام)، والباقي اختياري.
 * - رقم الهيكل 17 خانة بلا I وO وQ بعد تطبيعه، وإن غاب وكان مطلوباً صار الطلب «بانتظار بيانات منك».
 * - موافقة رسائل الطلب إلزامية وتُحفظ بنصها، وموافقة التسويق خانة منفصلة غير محددة.
 */
import { z } from "zod";
import { CART_MAX_LINES, CART_MAX_QUANTITY, normalizeCart, toCartItem, type CartItem } from "@/lib/db/orders/cart";
import { isSaudiMobile, isShortAddress, normalizePhone, normalizeShortAddress } from "@/lib/domain/address";
import type { Fulfillment, RequestStage } from "@/lib/domain/types";
import { isCompleteVin } from "@/lib/vin";

/** نص موافقة رسائل الطلب كما يظهر للعميل ويُحفظ في حسابه (customers.order_messages_consent_text) */
export const ORDER_MESSAGES_CONSENT_TEXT =
  "أوافق توصلني رسائل طلبي على واتساب من رقم ترست درايف: التأكيد والمبلغ ورابط الدفع وتحديثات الطلب والشحن.";

/** خانة التسويق المنفصلة (غير محددة مسبقاً) */
export const MARKETING_CONSENT_TEXT = "أبغى توصلني عروض ترست درايف على واتساب";

export const ORDER_MESSAGES = {
  items: "سلتك فاضية، أضف قطعة أول",
  item: "في السلة بند غير صحيح، احذفه وأضفه من صفحة القطعة",
  fulfillment: "اختر طريقة الاستلام",
  city: "اختر مدينتك من القائمة",
  address: "اكتب عنوان التوصيل",
  recipient_name: "اكتب اسم المستلم",
  recipient_phone: "اكتب جوال المستلم: 05 ثم 8 أرقام",
  district: "اكتب الحي",
  short_address: "العنوان المختصر 4 حروف إنجليزية ثم 4 أرقام، مثل RRRD2929",
  street: "اسم الشارع أطول من اللازم",
  building_number: "رقم المبنى أرقام فقط",
  additional_number: "الرقم الإضافي أرقام فقط",
  postal_code: "الرمز البريدي 5 أرقام",
  notes: "الوصف أطول من 300 حرف",
  vin: "رقم الهيكل 17 خانة: حروف إنجليزية وأرقام بلا I وO وQ",
  slot: "اختر يوم التركيب ووقته",
  consent: "وافق على رسائل الطلب على واتساب عشان نقدر نأكد طلبك",
  key: "تعذّر الإرسال، حدّث الصفحة وجرّب مرة ثانية",
} as const;

/** أرقام عربية أو فارسية ← لاتينية */
function latin(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** «jtm hv05j6 04123456» ← «JTMHV05J604123456»: أرقام لاتينية، وحروف كبيرة، بلا مسافات ولا شرطات */
export function normalizeVin(input: string): string {
  return latin(input).replace(/[\s‏‎_-]+/g, "").toUpperCase();
}

const SLUG = /^[a-z0-9][a-z0-9_-]{0,79}$/;

/** نص اختياري: الفارغ null */
function optionalText(max: number, message: string) {
  return z
    .string()
    .max(max * 2)
    .nullish()
    .transform((v) => {
      const t = (v ?? "").replace(/\s+/g, " ").trim();
      return t ? t : null;
    })
    .refine((v) => v === null || v.length <= max, { error: message });
}

/** أرقام اختيارية بطول محدد: الفارغ null */
function optionalDigits(pattern: RegExp, message: string) {
  return z
    .string()
    .max(20)
    .nullish()
    .transform((v) => {
      const t = latin(v ?? "").replace(/\s+/g, "");
      return t ? t : null;
    })
    .refine((v) => v === null || pattern.test(v), { error: message });
}

export const itemVehicleSchema = z
  .object({
    vehicle_slug: z.string().trim().max(80).nullish(),
    generation_id: z.string().trim().max(80).nullish(),
    label: z.string().trim().max(120).default(""),
  })
  .nullish()
  .transform((v) => (v ? { vehicle_slug: v.vehicle_slug || null, generation_id: v.generation_id || null, label: v.label } : null));

/** بند قطعة في السلة — بلا سعر */
export const cartItemSchema = z
  .object({
    item_type: z.literal("part", { error: ORDER_MESSAGES.item }),
    item_ref: z.string({ error: ORDER_MESSAGES.item }).trim().regex(SLUG, { error: ORDER_MESSAGES.item }),
    grade: z.string({ error: ORDER_MESSAGES.item }).trim().regex(/^[a-z_]{1,20}$/, { error: ORDER_MESSAGES.item }),
    quantity: z.number({ error: ORDER_MESSAGES.item }).int().min(1).max(CART_MAX_QUANTITY),
    vehicle: itemVehicleSchema,
  })
  .transform((v): CartItem => toCartItem({ item_type: "part", item_ref: v.item_ref, grade: v.grade, quantity: v.quantity, vehicle: v.vehicle }));

/**
 * سلة من الجهاز أو من الجدول: البند غير الصالح يُترك ولا يُفشل السلة كلها (نسخة قديمة على الجهاز)،
 * والمكرر يُجمع، وما زاد عن 50 بنداً يُترك.
 */
export function parseCartItems(input: unknown): CartItem[] {
  if (!Array.isArray(input)) return [];
  const out: CartItem[] = [];
  for (const raw of input.slice(0, CART_MAX_LINES * 2)) {
    const parsed = cartItemSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return normalizeCart(out);
}

/** عنوان التوصيل (أعمدة addresses) — المدينة تأتي من اختيار الطلب */
export const addressSchema = z.object({
  recipient_name: z
    .string({ error: ORDER_MESSAGES.recipient_name })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .refine((v) => v.length >= 2 && v.length <= 60, { error: ORDER_MESSAGES.recipient_name }),
  recipient_phone: z
    .string({ error: ORDER_MESSAGES.recipient_phone })
    .max(30, { error: ORDER_MESSAGES.recipient_phone })
    .transform((v) => normalizePhone(v))
    .refine(isSaudiMobile, { error: ORDER_MESSAGES.recipient_phone }),
  district: z
    .string({ error: ORDER_MESSAGES.district })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .refine((v) => v.length >= 1 && v.length <= 80, { error: ORDER_MESSAGES.district }),
  short_address: z
    .string({ error: ORDER_MESSAGES.short_address })
    .max(30, { error: ORDER_MESSAGES.short_address })
    .transform((v) => normalizeShortAddress(v))
    .refine(isShortAddress, { error: ORDER_MESSAGES.short_address }),
  street: optionalText(100, ORDER_MESSAGES.street),
  building_number: optionalDigits(/^[0-9]{1,6}$/, ORDER_MESSAGES.building_number),
  additional_number: optionalDigits(/^[0-9]{1,6}$/, ORDER_MESSAGES.additional_number),
  postal_code: optionalDigits(/^[0-9]{5}$/, ORDER_MESSAGES.postal_code),
  notes: optionalText(300, ORDER_MESSAGES.notes),
});
export type AddressInput = z.input<typeof addressSchema>;
export type AddressValues = z.output<typeof addressSchema>;

/** رقم الهيكل: الفارغ null، والمكتوب يُطبَّع ويُفحص */
export const vinSchema = z
  .string()
  .max(60, { error: ORDER_MESSAGES.vin })
  .nullish()
  .transform((v) => {
    const t = normalizeVin(v ?? "");
    return t ? t : null;
  })
  .refine((v) => v === null || isCompleteVin(v), { error: ORDER_MESSAGES.vin });

export const FULFILLMENTS = ["fit", "pickup", "ship", "local"] as const;

/** مدخل «أرسل الطلب» من صفحة الإتمام */
export const checkoutSchema = z
  .object({
    idempotency_key: z
      .string({ error: ORDER_MESSAGES.key })
      .trim()
      .regex(/^[A-Za-z0-9-]{8,100}$/, { error: ORDER_MESSAGES.key }),
    items: z.array(cartItemSchema, { error: ORDER_MESSAGES.items }).min(1, { error: ORDER_MESSAGES.items }).max(CART_MAX_LINES, { error: ORDER_MESSAGES.items }),
    fulfillment: z.enum(FULFILLMENTS, { error: ORDER_MESSAGES.fulfillment }),
    city_id: z
      .string()
      .trim()
      .nullish()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || SLUG.test(v), { error: ORDER_MESSAGES.city }),
    address: addressSchema.nullish(),
    /** موعد التركيب المفضل (fit): «YYYY-MM-DD» و«HH:MM»، والقاعدة تتحقق من الدوام والعطل */
    slot_date: z
      .string()
      .trim()
      .nullish()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), { error: ORDER_MESSAGES.slot }),
    slot_time: z
      .string()
      .trim()
      .nullish()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), { error: ORDER_MESSAGES.slot }),
    vin: vinSchema,
    istimara_media_id: z.uuid({ error: "الصورة ما وصلت، ارفعها مرة ثانية" }).nullish(),
    notes: optionalText(300, "الملاحظات أطول من 300 حرف"),
    consent: z.literal(true, { error: ORDER_MESSAGES.consent }),
    marketing: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.fulfillment === "ship" && !v.city_id) ctx.addIssue({ code: "custom", path: ["city_id"], message: ORDER_MESSAGES.city });
    if ((v.fulfillment === "ship" || v.fulfillment === "local") && !v.address) {
      ctx.addIssue({ code: "custom", path: ["address"], message: ORDER_MESSAGES.address });
    }
    if (v.fulfillment === "fit" && (!v.slot_date || !v.slot_time)) {
      ctx.addIssue({ code: "custom", path: ["slot_date"], message: ORDER_MESSAGES.slot });
    }
  })
  .transform((v) => {
    const delivery = v.fulfillment === "ship" || v.fulfillment === "local";
    return {
      ...v,
      items: normalizeCart(v.items),
      // ما لا يخص طريقة الاستلام يسقط: المدينة للتوصيل للمدن، والعنوان ورقم الهيكل للتوصيل، والموعد للتركيب
      city_id: v.fulfillment === "ship" ? v.city_id : null,
      address: delivery ? (v.address ?? null) : null,
      vin: delivery ? v.vin : null,
      istimara_media_id: delivery ? (v.istimara_media_id ?? null) : null,
      slot_date: v.fulfillment === "fit" ? v.slot_date : null,
      slot_time: v.fulfillment === "fit" ? v.slot_time : null,
    };
  });
export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutValues = z.output<typeof checkoutSchema>;

/** ما تحتاجه صفحة الإتمام بعد الإرسال: الطلب كما حُفظ (الرمز وموعد الرد، والمبالغ التي يلتزم بها المركز) */
export interface SentOrder {
  id: string;
  code: string;
  kind: "part";
  stage: RequestStage;
  submitted_at: string;
  paused_ms: number;
  awaiting_since: string | null;
  awaiting_fields: string[] | null;
  fulfillment: Fulfillment | null;
  /** بالهللة، وnull = «بعد التأكيد» */
  items_subtotal: number | null;
  shipping_fee: number | null;
  total: number | null;
}

export type SubmitCheckoutResult =
  | { ok: true; request: SentOrder }
  | {
      ok: false;
      error: string;
      /** رسالة القاعدة (DbErrorMessage) أو not_authenticated — الواجهة تفتح الدخول من جديد بها */
      code: string | null;
      field?: string | null;
    };

/** عنوان محفوظ في الحساب («عناويني») كما يملأ نموذج الإتمام */
export interface SavedAddress {
  id: string;
  city_id: string;
  recipient_name: string;
  recipient_phone: string;
  district: string;
  short_address: string;
  street: string;
  building_number: string;
  additional_number: string;
  postal_code: string;
  notes: string;
  is_default: boolean;
}

export interface OrderIssue {
  /** مسار الحقل: «address.short_address» أو «vin» أو «consent» … */
  field: string;
  message: string;
}

/** كل أخطاء المخطط بحقولها — أول خطأ لكل حقل */
export function orderIssues(error: z.ZodError): OrderIssue[] {
  const seen = new Set<string>();
  const out: OrderIssue[] = [];
  for (const issue of error.issues) {
    const field = issue.path.map(String).join(".") || "form";
    if (seen.has(field)) continue;
    seen.add(field);
    out.push({ field, message: issue.message });
  }
  return out;
}
