/**
 * مخططات zod لما بعد الطلب (برومت v3.0 §4.1 و§4.5): إلغاء الطلب، وإكمال البيانات، وتصحيح العنوان، وتأكيد
 * وصول الكراتين، والتقييم، والإرجاع وبلاغ التلف، والطلب المفقود. بلا server-only فيقرؤها المتصفح أيضاً
 * للتحقق قبل الإرسال. رسائلها عربية قصيرة تظهر للعميل كما هي.
 */
import { z } from "zod";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AFTER_MESSAGES = {
  request: "الطلب غير صحيح",
  reason: "السبب أطول من اللازم",
  vin: "رقم الهيكل 17 خانة من الأرقام والحروف الإنجليزية، بلا I وO وQ",
  nothing: "اكتب رقم الهيكل أو ارفع صورة الاستمارة أو اختر العنوان",
  address: "اختر العنوان",
  cartons: "اكتب عدد الكراتين اللي وصلتك (من 0 إلى 100)",
  arrivalOk: "اختر: وصلت سليمة، أو فيها تلف",
  rating: "اختر تقييماً من 1 إلى 5",
  comment: "التعليق أطول من اللازم (1000 حرف)",
  token: "رابط التقييم غير صحيح",
  type: "اختر نوع الطلب",
  items: "اختر القطعة اللي تبي ترجعها",
  quantity: "الكمية غير صحيحة",
  photos: "الصور كثيرة (6 كحد أقصى)",
  returnReason: "السبب أطول من اللازم (500 حرف)",
  photosRequired: "أضف صورة التلف",
} as const;

const uuid = z.string({ error: AFTER_MESSAGES.request }).regex(UUID, { error: AFTER_MESSAGES.request });
const cleanText = (max: number, message: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .refine((v) => v.length <= max, { error: message });

export const cancelOrderSchema = z.object({ request: uuid, reason: cleanText(200, AFTER_MESSAGES.reason).optional() });

/** رقم الهيكل 17 خانة بلا I وO وQ (نفس تحقق القاعدة) */
export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

export const resumeOrderSchema = z
  .object({
    request: uuid,
    vin: z
      .string()
      .transform((v) => v.replace(/\s+/g, "").toUpperCase())
      .refine((v) => v === "" || VIN_PATTERN.test(v), { error: AFTER_MESSAGES.vin })
      .optional(),
    istimara_media_id: uuid.optional(),
    address_id: uuid.optional(),
  })
  .refine((v) => !!v.vin || !!v.istimara_media_id || !!v.address_id, { error: AFTER_MESSAGES.nothing, path: ["vin"] });

export const updateAddressSchema = z.object({ request: uuid, address_id: z.string({ error: AFTER_MESSAGES.address }).regex(UUID, { error: AFTER_MESSAGES.address }) });

export const arrivalCheckSchema = z.object({
  request: uuid,
  cartons_received: z.coerce.number({ error: AFTER_MESSAGES.cartons }).int({ error: AFTER_MESSAGES.cartons }).min(0, { error: AFTER_MESSAGES.cartons }).max(100, { error: AFTER_MESSAGES.cartons }),
  ok: z.boolean({ error: AFTER_MESSAGES.arrivalOk }),
  note: cleanText(300, AFTER_MESSAGES.reason).optional(),
});

const rating = z.number({ error: AFTER_MESSAGES.rating }).int({ error: AFTER_MESSAGES.rating }).min(1, { error: AFTER_MESSAGES.rating }).max(5, { error: AFTER_MESSAGES.rating });

export const reviewSchema = z.object({
  token: z.string({ error: AFTER_MESSAGES.token }).min(20, { error: AFTER_MESSAGES.token }).max(200, { error: AFTER_MESSAGES.token }),
  part_rating: rating,
  packing_rating: rating.nullable().optional(),
  delivery_rating: rating.nullable().optional(),
  /** «القطعة طابقت سيارتك؟» */
  matched: z.boolean().nullable().optional(),
  comment: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length <= 1000, { error: AFTER_MESSAGES.comment })
    .optional(),
  photo_media_id: uuid.nullable().optional(),
  show_name: z.boolean().optional(),
});
export type ReviewFormInput = z.infer<typeof reviewSchema>;

export const RETURN_TYPES = ["withdrawal", "our_error", "transit_damage", "warranty"] as const;

export const returnSchema = z
  .object({
    request: uuid,
    type: z.enum(RETURN_TYPES, { error: AFTER_MESSAGES.type }),
    reason: cleanText(500, AFTER_MESSAGES.returnReason).optional(),
    items: z
      .array(z.object({ request_item_id: uuid, quantity: z.number({ error: AFTER_MESSAGES.quantity }).int({ error: AFTER_MESSAGES.quantity }).min(1, { error: AFTER_MESSAGES.quantity }).max(99, { error: AFTER_MESSAGES.quantity }) }))
      .min(1, { error: AFTER_MESSAGES.items })
      .max(20, { error: AFTER_MESSAGES.items }),
    photos: z.array(uuid).max(6, { error: AFTER_MESSAGES.photos }).optional(),
  })
  .refine((v) => v.type !== "transit_damage" || (v.photos?.length ?? 0) > 0, { error: AFTER_MESSAGES.photosRequired, path: ["photos"] });
export type ReturnFormInput = z.infer<typeof returnSchema>;

/** أسباب الطلب المفقود في القاعدة */
export const DEMAND_GAP_REASONS = ["no_result", "unavailable", "removed_item", "out_of_scope", "other"] as const;

export const demandGapSchema = z.object({
  reason: z.enum(DEMAND_GAP_REASONS).catch("other"),
  oem_number: z.string().max(60).optional(),
  part_name: z.string().max(120).optional(),
  make: z.string().max(60).optional(),
  model: z.string().max(60).optional(),
  year: z.number().int().min(1950).max(2100).nullable().optional(),
  city_name: z.string().max(60).optional(),
  search_text: z.string().max(300).nullable().optional(),
  query: z.string().max(300).nullable().optional(),
});
export type DemandGapInput = z.infer<typeof demandGapSchema>;
