/**
 * مدخلات مسارات الطلب التي تبقى بصفحاتها (برومت v3.0 §4.3): الحجز والتصفية والمفاتيح والسطحة. تحقق zod
 * في الخادم أولاً (خطة v3.0 §8)، ثم buildSubmitPayload يبني مدخل submit_order (SubmitOrderPayload) من
 * المدخلات والجداول نفسها: أسماء الخدمات والعرض والطقم من القاعدة لا من المتصفح، والسعر لا يُرسل أبداً
 * (الخادم يعيد حسابه)، ونص موافقة رسائل الطلب هو النص الظاهر فوق زر الإرسال.
 * بلا server-only: الأنواع والمخططات آمنة للمتصفح، والبناء دالة صافية تُختبر.
 */
import { z } from "zod";
import { ORDER_MESSAGES_CONSENT_TEXT, TOW_REASONS, TOW_SERVICE_LABEL } from "@/components/requests/texts";
import { KEY_SET_FULFILLMENT, KEY_SET_UNKNOWN } from "@/data/key-sets";
import type { RequestKind, RequestStage, RequestDetailJson, SubmitOrderPayload } from "@/lib/db/types";
import { isDateKey } from "@/lib/domain/working-hours";
import { formatYearRange } from "@/lib/format";
import { OTHER_SERVICE_KEY, PROBLEM_MAX, problemValid, selectionToRequest } from "@/lib/request-services";

/** رسائل النموذج — نفس ما تعرضه الصفحات قبل الإرسال */
export const REQUEST_MESSAGES = {
  invalid: "تعذّر الإرسال، حدّث الصفحة وجرّب مرة ثانية.",
  vehicle: "اختر سيارتك أو اكتبها.",
  day: "اختر اليوم من التقويم.",
  time: "اختر الفترة والوقت.",
  services: "اختر خدمة واحدة على الأقل.",
  problem: "اكتب المشكلة.",
  notes: "الملاحظات أطول من 300 حرف.",
  offer: "العرض غير متاح الحين.",
  grade: "اختر الجودة.",
  keyChoice: "اختر الطقم، أو «ما أعرف، حددوه لي».",
  keySet: "الطقم غير متاح لسيارتك. اختر غيره، أو «ما أعرف، حددوه لي».",
  reason: "اختر وش صار للسيارة.",
  location: "حدّد موقعك أو اكتبه.",
  band: "المسافة ما عادت في الجدول، اخترها مرة ثانية.",
} as const;

export const NOTES_MAX = 300;
export const LOCATION_MAX = 200;

/** معرّف الإرسال من المتصفح: نفس المعرّف يرجع نفس الطلب (ضغطتان = طلب واحد) */
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;
const SLOT_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** رابط الموقع كما يبنيه طلب السطحة من موقع الجهاز — لا روابط غيره */
export const MAP_LINK = /^https:\/\/maps\.google\.com\/\?q=-?\d{1,3}(\.\d{1,8})?,-?\d{1,3}(\.\d{1,8})?$/;

const vehicleSchema = z.object(
  {
    vehicle_id: z.string().max(64).nullish(),
    vehicle_slug: z.string().trim().max(80).nullish(),
    generation_id: z.string().trim().max(80).nullish(),
    label: z.string({ error: REQUEST_MESSAGES.vehicle }).trim().min(1, { error: REQUEST_MESSAGES.vehicle }).max(120, { error: REQUEST_MESSAGES.vehicle }),
  },
  { error: REQUEST_MESSAGES.vehicle },
);

const common = {
  idempotency_key: z.string({ error: REQUEST_MESSAGES.invalid }).regex(IDEMPOTENCY_KEY, { error: REQUEST_MESSAGES.invalid }),
  vehicle: vehicleSchema,
  notes: z.string().max(NOTES_MAX, { error: REQUEST_MESSAGES.notes }).optional().default(""),
  /** سيارة كراجي التي اختيرت (سجل الجهاز) — تُرفع لحساب العميل بنفس معرّفها فيبقى الطلب مربوطاً بها */
  garage: z.array(z.unknown()).max(1).optional(),
};

const slot = {
  slot_date: z.string({ error: REQUEST_MESSAGES.day }).refine(isDateKey, { error: REQUEST_MESSAGES.day }),
  slot_time: z.string({ error: REQUEST_MESSAGES.time }).regex(SLOT_TIME, { error: REQUEST_MESSAGES.time }),
};

export const bookingRequestSchema = z.object({
  kind: z.literal("booking"),
  /** مفاتيح الخدمات بترتيب اختيارها، ومنها «other» */
  services: z.array(z.string().max(80)).min(1, { error: REQUEST_MESSAGES.services }).max(10, { error: REQUEST_MESSAGES.services }),
  problem: z.string().max(PROBLEM_MAX + 100, { error: REQUEST_MESSAGES.problem }).optional().default(""),
  ...slot,
  ...common,
});

export const tasfiyaRequestSchema = z.object({
  kind: z.literal("tasfiya"),
  offer: z.string({ error: REQUEST_MESSAGES.offer }).min(1, { error: REQUEST_MESSAGES.offer }).max(80, { error: REQUEST_MESSAGES.offer }),
  grade: z.string({ error: REQUEST_MESSAGES.grade }).min(1, { error: REQUEST_MESSAGES.grade }).max(20, { error: REQUEST_MESSAGES.grade }),
  ...slot,
  ...common,
});

export const keysRequestSchema = z.object({
  kind: z.literal("keys"),
  /** الطقم المختار، أو null: لا أطقم مسجلة لجيل السيارة (none) أو «ما أعرف، حددوه لي» (unsure) */
  key_set: z.string().max(120).nullable(),
  unknown: z.enum(["none", "unsure"]).nullish(),
  ...common,
});

export const towRequestSchema = z.object({
  kind: z.literal("tow"),
  reason: z.enum(TOW_REASONS, { error: REQUEST_MESSAGES.reason }),
  location: z.string().trim().max(LOCATION_MAX, { error: REQUEST_MESSAGES.location }).optional().default(""),
  map_link: z.string().regex(MAP_LINK, { error: REQUEST_MESSAGES.location }).nullish(),
  /** شريحة المسافة من جدول القائد إن اختارها العميل، أو null («ما أعرف») */
  band: z.string().max(60).nullish(),
  ...common,
});

export const submitRequestSchema = z.discriminatedUnion(
  "kind",
  [bookingRequestSchema, tasfiyaRequestSchema, keysRequestSchema, towRequestSchema],
  { error: REQUEST_MESSAGES.invalid },
);

export type SubmitRequestInput = z.input<typeof submitRequestSchema>;
export type ParsedRequest = z.output<typeof submitRequestSchema>;

/** المدخل كما تبنيه الصفحة قبل الإرسال: كل الحقول إلا معرّف الإرسال (يضيفه خطاف الإرسال) */
export type RequestDraft = SubmitRequestInput extends infer T ? (T extends unknown ? Omit<T, "idempotency_key"> : never) : never;

/** ما تحتاجه الصفحة بعد الإرسال (RequestSent): الرمز وموعد الرد الفعلي يُحسب من وقت الإرسال */
export interface SentRequest {
  id: string;
  code: string;
  kind: RequestKind;
  stage: RequestStage;
  submitted_at: string;
  paused_ms: number;
  awaiting_since: string | null;
  awaiting_fields: string[] | null;
}

export type SubmitRequestResult =
  | { ok: true; request: SentRequest }
  | {
      ok: false;
      error: string;
      /** رسالة القاعدة (DbErrorMessage) أو not_authenticated — الواجهة تفتح الدخول من جديد بها */
      code: string | null;
      field?: string | null;
    };

/** أول خطأ في المدخلات برسالته وحقله */
export function firstRequestIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  const field = issue?.path?.find((p): p is string => typeof p === "string" && p !== "kind") ?? null;
  return { message: issue?.message ?? REQUEST_MESSAGES.invalid, field };
}

/** ما يُقرأ من الجداول لبناء الطلب: أسماء الخدمات والعرض والجودات والطقم وشرائح السطحة */
export interface RequestCatalog {
  services: readonly { slug: string; name: string }[];
  offer: { slug: string; title: string; year_from: number; year_to: number } | null;
  grades: readonly { key: string; name: string }[];
  keySet: { id: string; name: string; generation_id: string } | null;
  towBands: readonly { key: string; label: string }[];
}

export type BuildResult = { ok: true; payload: SubmitOrderPayload } | { ok: false; error: string; field: string | null };

const fail = (error: string, field: string | null = null): BuildResult => ({ ok: false, error, field });

/** سيارة الطلب: المعرّف لسيارة كراجي بصيغة UUID فقط (سجلات الجهاز الأقدم لا تُرسل معرّفها) */
function vehicleOf(input: ParsedRequest["vehicle"], generationId?: string | null): NonNullable<SubmitOrderPayload["vehicle"]> {
  const id = input.vehicle_id && UUID.test(input.vehicle_id) ? input.vehicle_id.toLowerCase() : null;
  return {
    vehicle_id: id,
    vehicle_slug: input.vehicle_slug || null,
    generation_id: (input.generation_id || generationId) ?? null,
    label: input.label,
  };
}

/**
 * مدخل submit_order لطلب من الأنواع الأربعة. الخادم (القاعدة) يتحقق من الموعد والسعة والخدمات والطقم
 * والعرض ويعيد حساب كل سعر، وهنا ما يلزم قبل ذلك: الأسماء من الجداول، و«أخرى» بمشكلتها، والموافقة.
 */
export function buildSubmitPayload(input: ParsedRequest, catalog: RequestCatalog): BuildResult {
  const base = {
    idempotency_key: input.idempotency_key,
    notes: input.notes.trim(),
    consent: { order_messages: true as const, text: ORDER_MESSAGES_CONSENT_TEXT },
  };

  if (input.kind === "booking") {
    const selection = selectionToRequest(input.services, catalog.services, input.problem);
    if (!selection) return fail(REQUEST_MESSAGES.services, "services");
    const hasOther = selection.services.some((s) => s.service_slug === null);
    if (hasOther && !problemValid(input.problem)) return fail(REQUEST_MESSAGES.problem, "problem");
    return {
      ok: true,
      payload: {
        ...base,
        kind: "booking",
        vehicle: vehicleOf(input.vehicle),
        service_key: selection.service_key,
        service_label: selection.service_label,
        services: selection.services.map((s) => ({ service_slug: s.service_slug, label: s.label })),
        problem_text: hasOther ? selection.problem_text : null,
        slot_date: input.slot_date,
        slot_time: input.slot_time,
        details: [],
      },
    };
  }

  if (input.kind === "tasfiya") {
    const offer = catalog.offer;
    if (!offer || offer.slug !== input.offer) return fail(REQUEST_MESSAGES.offer, "offer");
    const grade = catalog.grades.find((g) => g.key === input.grade);
    if (!grade) return fail(REQUEST_MESSAGES.grade, "grade");
    return {
      ok: true,
      payload: {
        ...base,
        kind: "tasfiya",
        vehicle: vehicleOf(input.vehicle),
        service_key: offer.slug,
        service_label: `${offer.title} ${formatYearRange(offer.year_from, offer.year_to)}`,
        items: [{ item_type: "tasfiya", item_ref: offer.slug, grade: grade.key, quantity: 1 }],
        slot_date: input.slot_date,
        slot_time: input.slot_time,
        details: [{ label: "الجودة", value: grade.name }],
      },
    };
  }

  if (input.kind === "keys") {
    let details: RequestDetailJson[];
    if (input.key_set !== null) {
      const set = catalog.keySet;
      if (!set || set.id !== input.key_set) return fail(REQUEST_MESSAGES.keySet, "key_set");
      details = [{ label: "الاستلام", value: KEY_SET_FULFILLMENT }];
      return {
        ok: true,
        payload: {
          ...base,
          kind: "keys",
          vehicle: vehicleOf(input.vehicle, set.generation_id),
          service_key: set.id,
          service_label: set.name,
          items: [{ item_type: "key_set", item_ref: set.id, quantity: 1 }],
          details,
        },
      };
    }
    if (!input.unknown) return fail(REQUEST_MESSAGES.keyChoice, "key_set");
    details = [
      { label: "نوع الطقم", value: input.unknown === "none" ? KEY_SET_UNKNOWN.pending : KEY_SET_UNKNOWN.option },
      { label: "الاستلام", value: KEY_SET_FULFILLMENT },
    ];
    return {
      ok: true,
      payload: {
        ...base,
        kind: "keys",
        vehicle: vehicleOf(input.vehicle),
        service_key: KEY_SET_UNKNOWN.key,
        service_label: KEY_SET_UNKNOWN.label,
        items: [{ item_type: "key_set", item_ref: null, quantity: 1, label: KEY_SET_UNKNOWN.label }],
        details,
      },
    };
  }

  // السطحة: السبب والموقع، وشريحة المسافة إن اختيرت (وإلا تُسعَّر لهذا الطلب بعد الاعتماد)
  const location = input.location.trim();
  const mapLink = input.map_link ?? null;
  if (!location && !mapLink) return fail(REQUEST_MESSAGES.location, "location");
  let band: { key: string; label: string } | null = null;
  if (input.band) {
    band = catalog.towBands.find((b) => b.key === input.band) ?? null;
    if (!band) return fail(REQUEST_MESSAGES.band, "band");
  }
  return {
    ok: true,
    payload: {
      ...base,
      kind: "tow",
      vehicle: vehicleOf(input.vehicle),
      service_key: "tow",
      service_label: TOW_SERVICE_LABEL,
      items: [{ item_type: "tow", item_ref: band?.key ?? null, quantity: 1, label: TOW_SERVICE_LABEL }],
      details: [
        { label: "المشكلة", value: input.reason },
        ...(location ? [{ label: "الموقع", value: location }] : []),
        ...(mapLink ? [{ label: "الموقع على الخريطة", value: mapLink }] : []),
        ...(band ? [{ label: "المسافة", value: band.label }] : []),
      ],
    },
  };
}

/** هل في الاختيار «أخرى»؟ (للنموذج قبل الإرسال) */
export function picksOther(services: readonly string[]): boolean {
  return services.includes(OTHER_SERVICE_KEY);
}
