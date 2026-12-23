/**
 * مدخلات قسم الطلبات في لوحة التحكم (برومت v3.0 §5.3): تحقق zod في الخادم أولاً (خطة §8)، ثم الجلسة
 * والصلاحية، ثم دالة القاعدة. المبالغ يكتبها الموظف بالريال (أرقام عربية أو لاتينية) وتتحول هللات بلا كسور
 * عائمة (parseSarInput من src/lib/validation/admin/prices.ts). بلا server-only: آمنة للمتصفح.
 */
import { z } from "zod";
import { parseSarInput } from "./prices";

export const ORDER_MESSAGES = {
  invalid: "تعذّر تنفيذ الإجراء، حدّث الصفحة وجرّب مرة ثانية",
  amount: "اكتب المبلغ بالريال: أرقام فقط، وهللتان على الأكثر",
  amount_positive: "المبلغ لازم يكون أكبر من صفر",
  reason: "اكتب السبب (3 أحرف على الأقل)",
  reason_max: "السبب طويل (حتى 300 حرف)",
  reference: "اكتب رقم المرجع (حتى 80 حرفاً)",
  reference_required: "الرابط اليدوي يحتاج رقم المرجع",
  date: "اختر تاريخاً صحيحاً",
  time: "اختر موعداً صحيحاً",
  fields: "اختر ما ينقص العميل",
  discount_value: "اكتب مبلغ الخصم بالريال، أو نسبة بين 1 و99",
  note: "اكتب الملاحظة (حتى 1000 حرف)",
  phone: "اكتب جوال السائق: 05xxxxxxxx",
  name: "اكتب الاسم (حتى 80 حرفاً)",
  part_number: "اكتب رقم القطعة (حتى 60 حرفاً)",
  items: "اختر بنداً واحداً على الأقل",
  price_scope: "اختر لمن يُحفظ السعر",
} as const;

const uuid = z.guid({ error: ORDER_MESSAGES.invalid });
export const STAGES = [
  "requested",
  "awaiting_data",
  "confirmed",
  "paid",
  "prep",
  "install",
  "ready",
  "shipped",
  "delivered",
  "cancelled",
] as const;
const stage = z.enum(STAGES, { error: ORDER_MESSAGES.invalid });

/** مبلغ بالريال نصاً ← هللات موجبة */
const sarPositive = z
  .string({ error: ORDER_MESSAGES.amount })
  .transform((value, ctx) => {
    const parsed = parseSarInput(value);
    if (!parsed.ok || parsed.halalas === null) {
      ctx.addIssue({ code: "custom", message: ORDER_MESSAGES.amount });
      return z.NEVER;
    }
    if (parsed.halalas <= 0) {
      ctx.addIssue({ code: "custom", message: ORDER_MESSAGES.amount_positive });
      return z.NEVER;
    }
    return parsed.halalas;
  });

const reason = z
  .string({ error: ORDER_MESSAGES.reason })
  .transform((v) => v.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(3, { error: ORDER_MESSAGES.reason })
      .max(300, { error: ORDER_MESSAGES.reason_max }),
  );

const optionalText = (max: number, message: string) =>
  z
    .string()
    .max(max, { error: message })
    .transform((v) => v.trim())
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const dateKey = z
  .string({ error: ORDER_MESSAGES.date })
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: ORDER_MESSAGES.date });
const clock = z
  .string({ error: ORDER_MESSAGES.time })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: ORDER_MESSAGES.time });

/* ───────────── الاعتماد ───────────── */

export const approveSchema = z.object({
  request_id: uuid,
  expected: z.literal("requested").default("requested"),
  /** كامل، أو عربون بنسبة القائد، أو كاش في المركز. المبلغ لا يُدخل: يحسبه الخادم من البنود والرسوم */
  payment_type: z.enum(["full", "deposit", "cash"], {
    error: ORDER_MESSAGES.invalid,
  }),
  origin_id: z.string().min(1).max(40).optional().nullable(),
  approved_date: dateKey.optional().nullable(),
  approved_time: clock.optional().nullable(),
  reservations: z
    .array(
      z.object({
        request_item_id: uuid,
        inventory_id: uuid,
        quantity: z.number().int().min(1).max(99),
      }),
      { error: ORDER_MESSAGES.invalid },
    )
    .max(40)
    .default([]),
});
export type ApproveInput = z.infer<typeof approveSchema>;

export const itemAvailabilitySchema = z.object({
  item_id: uuid,
  expected: stage.default("requested"),
});

export const requestDataSchema = z.object({
  request_id: uuid,
  expected: stage.default("requested"),
  fields: z
    .array(z.enum(["vin", "address"]), { error: ORDER_MESSAGES.fields })
    .min(1, { error: ORDER_MESSAGES.fields })
    .max(2),
});

/* ───────────── المرحلة والدفع ───────────── */

export const transitionSchema = z.object({
  request_id: uuid,
  expected: stage,
  to: stage,
  reason: optionalText(300, ORDER_MESSAGES.reason_max),
});

export const cancelSchema = z.object({
  request_id: uuid,
  expected: stage,
  reason,
});

export const confirmPaymentSchema = z
  .object({
    request_id: uuid,
    method: z.enum(["cash", "manual_link"], { error: ORDER_MESSAGES.invalid }),
    amount: sarPositive,
    reference: optionalText(80, ORDER_MESSAGES.reference),
    note: optionalText(300, ORDER_MESSAGES.reason_max),
  })
  .superRefine((value, ctx) => {
    if (value.method === "manual_link" && !value.reference)
      ctx.addIssue({
        code: "custom",
        path: ["reference"],
        message: ORDER_MESSAGES.reference_required,
      });
  });

export const refundSchema = z
  .object({
    request_id: uuid,
    amount: sarPositive,
    reason,
    method: z.enum(["cash", "manual_link"], { error: ORDER_MESSAGES.invalid }),
    reference: optionalText(80, ORDER_MESSAGES.reference),
  })
  .superRefine((value, ctx) => {
    if (value.method === "manual_link" && !value.reference)
      ctx.addIssue({
        code: "custom",
        path: ["reference"],
        message: ORDER_MESSAGES.reference_required,
      });
  });

export const issueInvoiceSchema = z.object({ request_id: uuid });

/* ───────────── الرسالة ───────────── */

export const markOpenedSchema = z.object({
  request_id: uuid,
  template_key: z.string().min(1).max(60),
  body: z.string().min(1).max(4000),
});

export const markSentSchema = z.object({
  request_id: uuid,
  notification_id: uuid.optional().nullable(),
});

/* ───────────── الموعد والسطحة ───────────── */

export const rescheduleSchema = z.object({
  request_id: uuid,
  date: dateKey,
  time: clock,
  reason: optionalText(300, ORDER_MESSAGES.reason_max),
});

export const towBandSchema = z.object({
  request_id: uuid,
  band: z.string().min(1).max(60),
});

const phone = z
  .string({ error: ORDER_MESSAGES.phone })
  .transform((v) =>
    v
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\s-]/g, ""),
  )
  .pipe(
    z.string().regex(/^(?:\+?966|0)?5\d{8}$/, { error: ORDER_MESSAGES.phone }),
  );

export const towDriverSchema = z.object({
  request_id: uuid,
  name: z
    .string({ error: ORDER_MESSAGES.name })
    .trim()
    .min(2, { error: ORDER_MESSAGES.name })
    .max(80, { error: ORDER_MESSAGES.name }),
  phone,
  plate: optionalText(20, ORDER_MESSAGES.name),
});

/* ───────────── التسعير والخصم والبنود ───────────── */

export const resolvePriceRequestSchema = z.object({
  price_request_id: uuid,
  price: z.string({ error: ORDER_MESSAGES.amount }).transform((value, ctx) => {
    const parsed = parseSarInput(value);
    if (!parsed.ok || parsed.halalas === null || parsed.halalas < 0) {
      ctx.addIssue({ code: "custom", message: ORDER_MESSAGES.amount });
      return z.NEVER;
    }
    return parsed.halalas;
  }),
  /** «لهذه السيارة» generation، أو «عام» general، أو لهذا الطلب وحده request */
  scope: z.enum(["generation", "general", "request"], {
    error: ORDER_MESSAGES.price_scope,
  }),
  warranty_months: z.number().int().min(0).max(120).optional().nullable(),
});

export const requestDiscountSchema = z
  .object({
    request_id: uuid,
    kind: z.enum(["amount", "percent"], {
      error: ORDER_MESSAGES.discount_value,
    }),
    value: z.string({ error: ORDER_MESSAGES.discount_value }),
    reason,
  })
  .transform((v, ctx) => {
    if (v.kind === "amount") {
      const parsed = parseSarInput(v.value);
      if (!parsed.ok || parsed.halalas === null || parsed.halalas <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["value"],
          message: ORDER_MESSAGES.discount_value,
        });
        return z.NEVER;
      }
      return {
        request_id: v.request_id,
        amount: parsed.halalas,
        percent: null as number | null,
        reason: v.reason,
      };
    }
    const percent = Number(
      v.value
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/%/g, "")
        .trim(),
    );
    if (!Number.isInteger(percent) || percent < 1 || percent > 99) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: ORDER_MESSAGES.discount_value,
      });
      return z.NEVER;
    }
    return {
      request_id: v.request_id,
      amount: null as number | null,
      percent,
      reason: v.reason,
    };
  });

export const decideDiscountSchema = z.object({
  discount_id: uuid,
  approve: z.boolean(),
  note: optionalText(300, ORDER_MESSAGES.reason_max),
});

export const addItemsSchema = z.object({
  request_id: uuid,
  items: z
    .array(
      z.object({
        item_type: z.enum(["part", "labor"], { error: ORDER_MESSAGES.invalid }),
        item_ref: z.string().min(1).max(80),
        grade: z.string().min(1).max(20).optional().nullable(),
        quantity: z.number().int().min(1).max(20).default(1),
        label: z.string().max(120).optional(),
      }),
      { error: ORDER_MESSAGES.items },
    )
    .min(1, { error: ORDER_MESSAGES.items })
    .max(30),
});

export const matchItemSchema = z.object({
  item_id: uuid,
  part_number: z
    .string({ error: ORDER_MESSAGES.part_number })
    .trim()
    .min(1, { error: ORDER_MESSAGES.part_number })
    .max(60, { error: ORDER_MESSAGES.part_number }),
  brand: optionalText(60, ORDER_MESSAGES.part_number),
  alternatives: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
});

/* ───────────── الملاحظات والتسليم ───────────── */

export const noteSchema = z.object({
  request_id: uuid,
  body: z
    .string({ error: ORDER_MESSAGES.note })
    .trim()
    .min(1, { error: ORDER_MESSAGES.note })
    .max(1000, { error: ORDER_MESSAGES.note }),
});

const angle = z.object({
  before: z.string().max(20),
  after: z.string().max(20),
  min: z.string().max(20),
  max: z.string().max(20),
});
const wheel = z.object({ camber: angle, caster: angle, toe: angle });

export const kashfiyaFormSchema = z.object({
  electrical: z
    .array(
      z.object({
        label: z.string().max(80),
        before: z.string().max(120),
        after: z.string().max(120),
      }),
    )
    .max(30),
  alignment: z.object({
    "front-left": wheel,
    "front-right": wheel,
    "rear-left": wheel,
    "rear-right": wheel,
  }),
  photos: z.object({ before: uuid.nullable(), after: uuid.nullable() }),
});

export const deliverSchema = z.object({
  request_id: uuid,
  expected: stage,
  kashfiya: kashfiyaFormSchema.optional(),
});

/** أول رسالة خطأ مع اسم حقلها للعرض بجانبه */
export function firstOrderIssue(error: z.ZodError): {
  message: string;
  field: string | null;
} {
  const issue = error.issues[0];
  if (!issue) return { message: ORDER_MESSAGES.invalid, field: null };
  const field =
    [...issue.path].reverse().find((p): p is string => typeof p === "string") ??
    null;
  return { message: issue.message || ORDER_MESSAGES.invalid, field };
}
