/**
 * مدخلات شاشات المحتوى في لوحة التحكم (برومت v3.0 §5.6): تحقق zod في الخادم أولاً، ثم الجلسة والصلاحية،
 * ثم الكتابة (RLS ومحفّزات القاعدة تحرس مرة ثانية). بلا server-only: المخططات والدوال الصافية آمنة للمتصفح
 * وتُستعمل في المعاينة الحية. لا نص سياسة ولا سؤال يُكتب من عندنا: الحقول يعبّيها المالك.
 */
import { z } from "zod";
import { MESSAGE_VARIABLES } from "@/data/messages";
import { MEDIA_KINDS } from "@/lib/media/types";

export const CONTENT_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  faqQ: "اكتب السؤال: من 3 أحرف إلى 200",
  faqA: "اكتب الجواب: من 3 أحرف إلى 1500",
  faqScopes: "اختر مكاناً واحداً على الأقل يظهر فيه السؤال",
  faqId: "معرّف السؤال غير صحيح",
  tow: "اكتب النص: من حرفين إلى 600",
  templateName: "اكتب اسم القالب: من 3 أحرف إلى 80",
  templateBody: "اكتب نص الرسالة: من 5 أحرف إلى 2000",
  templateKey: "مفتاح القالب غير صحيح",
  policySlug: "السياسة غير صحيحة",
  policyTitle: "اكتب عنوان السياسة: من 3 أحرف إلى 120",
  policyBody: "نص السياسة طويل: الحد 20000 حرف",
  policyApproveEmpty: "ما تنعتمد سياسة بلا نص: اكتب النص وانتظر حفظه",
  version: "رقم النسخة غير صحيح",
  versionId: "النسخة غير صحيحة",
  mediaAlt: "اكتب وصفاً للصورة: من حرف إلى 200",
  mediaId: "الصورة غير صحيحة",
  mediaKind: "نوع الصورة غير صحيح",
} as const;

export const FAQ_SCOPES = ["home", "support", "keys", "tasfiya"] as const;
export type FaqScopeKey = (typeof FAQ_SCOPES)[number];

export const FAQ_SCOPE_LABELS: Readonly<Record<FaqScopeKey, string>> = {
  home: "الرئيسية وعن TD",
  support: "صفحة الدعم (القائمة الكاملة)",
  keys: "متجر المفاتيح",
  tasfiya: "عروض التصفية",
};

export const MAX_FAQ_Q = 200;
export const MAX_FAQ_A = 1500;
export const MAX_TOW_TEXT = 600;
export const MAX_TEMPLATE_BODY = 2000;
export const MAX_POLICY_BODY = 20000;
export const MAX_ALT = 200;

const text = (min: number, max: number, message: string) =>
  z
    .string({ error: message })
    .transform((v) => v.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().min(min, { error: message }).max(max, { error: message }));

/** معرّف السؤال: حروف لاتينية صغيرة وأرقام وشرطة، يتولد في الخادم للجديد */
export const faqIdSchema = z.string({ error: CONTENT_MESSAGES.faqId }).regex(/^[a-z0-9][a-z0-9-]{0,39}$/, { error: CONTENT_MESSAGES.faqId });

const faqFields = {
  scopes: z
    .array(z.enum(FAQ_SCOPES), { error: CONTENT_MESSAGES.faqScopes })
    .min(1, { error: CONTENT_MESSAGES.faqScopes })
    .transform((v) => [...new Set(v)]),
  q: text(3, MAX_FAQ_Q, CONTENT_MESSAGES.faqQ),
  a: text(3, MAX_FAQ_A, CONTENT_MESSAGES.faqA),
};

export const createFaqSchema = z.object(faqFields);
export const saveFaqSchema = z.object({ id: faqIdSchema, ...faqFields });
export const deleteFaqSchema = z.object({ id: faqIdSchema });
/** الترتيب: كل المعرّفات بالترتيب الجديد، فلا يضيع سؤال ولا يتكرر */
export const reorderFaqSchema = z.object({
  ids: z
    .array(faqIdSchema)
    .min(1, { error: CONTENT_MESSAGES.invalid })
    .max(200, { error: CONTENT_MESSAGES.invalid })
    .refine((ids) => new Set(ids).size === ids.length, { error: CONTENT_MESSAGES.invalid }),
});

/** نصوص السطحة الثلاثة (site.tow_policy وtow_scope وtow_excludes): الأعمدة غير فارغة في القاعدة */
export const towTextsSchema = z.object({
  tow_policy: text(2, MAX_TOW_TEXT, CONTENT_MESSAGES.tow),
  tow_scope: text(2, MAX_TOW_TEXT, CONTENT_MESSAGES.tow),
  tow_excludes: text(2, MAX_TOW_TEXT, CONTENT_MESSAGES.tow),
});
export type TowTexts = z.infer<typeof towTextsSchema>;

/** المتغيرات الموجودة في نص بصيغة {name} بلا تكرار */
export function templateVariablesIn(body: string): string[] {
  return [...new Set([...body.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))];
}

/** المتغيرات التي لا يعرفها النظام (وحدها تُرفض: غلطة كتابة تطلع للعميل كما هي) */
export function unknownTemplateVariables(body: string): string[] {
  const known: readonly string[] = MESSAGE_VARIABLES;
  return templateVariablesIn(body).filter((v) => !known.includes(v));
}

/** قيم المعاينة: أمثلة توضيحية لا بيانات عميل ولا مبالغ حقيقية */
export const TEMPLATE_PREVIEW_VALUES: Readonly<Record<(typeof MESSAGE_VARIABLES)[number], string>> = {
  name: "أبو سعد",
  service: "ميزان أذرعة بالكمبيوتر",
  date: "2026-12-28",
  time: "16:30",
  amount: "0",
  paymentType: "مبلغ كامل",
};

export const keySchema = z.string({ error: CONTENT_MESSAGES.templateKey }).regex(/^[a-z0-9_]+$/, { error: CONTENT_MESSAGES.templateKey }).max(60);

export const saveTemplateSchema = z
  .object({
    key: keySchema,
    name: text(3, 80, CONTENT_MESSAGES.templateName),
    body: text(5, MAX_TEMPLATE_BODY, CONTENT_MESSAGES.templateBody),
  })
  .superRefine((v, ctx) => {
    const unknown = unknownTemplateVariables(v.body);
    if (unknown.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: `متغيرات ما نعرفها: ${unknown.map((u) => `{${u}}`).join("، ")}. المتاح: ${MESSAGE_VARIABLES.map((m) => `{${m}}`).join("، ")}`,
      });
    }
  });

export const policySlugSchema = z.string({ error: CONTENT_MESSAGES.policySlug }).regex(/^[a-z0-9-]+$/, { error: CONTENT_MESSAGES.policySlug }).max(40);

/** حفظ مسودة السياسة: النص الفارغ يعني «ما كُتب بعد» (null في القاعدة) */
export const savePolicySchema = z.object({
  slug: policySlugSchema,
  title: text(3, 120, CONTENT_MESSAGES.policyTitle),
  body: z
    .string({ error: CONTENT_MESSAGES.policyBody })
    .transform((v) => v.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(MAX_POLICY_BODY, { error: CONTENT_MESSAGES.policyBody }))
    .transform((v) => (v === "" ? null : v)),
});

/** الاعتماد على النسخة التي رآها القائد: لو تغيرت بعدها تُرفض ويراجع */
export const approvePolicySchema = z.object({
  slug: policySlugSchema,
  version: z.number({ error: CONTENT_MESSAGES.version }).int({ error: CONTENT_MESSAGES.version }).min(1, { error: CONTENT_MESSAGES.version }),
});

export const restoreVersionSchema = z.object({
  version_id: z.number({ error: CONTENT_MESSAGES.versionId }).int({ error: CONTENT_MESSAGES.versionId }).min(1, { error: CONTENT_MESSAGES.versionId }),
});

export const mediaIdSchema = z.uuid({ error: CONTENT_MESSAGES.mediaId });
export const mediaAltSchema = text(1, MAX_ALT, CONTENT_MESSAGES.mediaAlt);

export const updateMediaAltSchema = z.object({ id: mediaIdSchema, alt: mediaAltSchema });
export const deleteMediaSchema = z.object({ id: mediaIdSchema });
export const replaceMediaFieldsSchema = z.object({ id: mediaIdSchema, alt: mediaAltSchema.optional() });

/** أنواع الصور التي ترفعها مكتبة المحتوى (غير صور العملاء والشحن) */
export const LIBRARY_KINDS = ["catalog", "vehicle", "key_set", "document_photo", "other"] as const satisfies readonly (typeof MEDIA_KINDS)[number][];
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
export const LIBRARY_KIND_LABELS: Readonly<Record<LibraryKind, string>> = {
  catalog: "قطع الغيار",
  vehicle: "السيارات",
  key_set: "المفاتيح",
  document_photo: "الوثائق والصور العامة",
  other: "أخرى",
};
export const libraryKindSchema = z.enum(LIBRARY_KINDS, { error: CONTENT_MESSAGES.mediaKind });

export const MEDIA_PAGE_SIZE = 24;

export const mediaQuerySchema = z.object({
  q: z.string().trim().max(80).default(""),
  kind: z.union([libraryKindSchema, z.literal("all")]).default("all"),
  page: z.number().int().min(1).max(10_000).default(1),
});
export type MediaQuery = z.infer<typeof mediaQuerySchema>;

export function firstContentIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  return { message: issue?.message ?? CONTENT_MESSAGES.invalid, field: issue?.path[0] != null ? String(issue.path[0]) : null };
}
