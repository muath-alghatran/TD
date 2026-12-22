/**
 * مدخلات شاشات المستخدمين والصلاحيات والمراقبة (برومت v3.0 §5.9، للقائد وحده): تحقق zod في الخادم أولاً،
 * ثم requireLeader، ثم دالة القاعدة. بلا server-only: الأنواع والمخططات آمنة للمتصفح.
 */
import { z } from "zod";
import { GRANTABLE_PERMISSIONS } from "@/lib/domain/permissions";

export const USER_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  username: "اسم المستخدم: حروف إنجليزية صغيرة وأرقام و . _ - من 3 إلى 32",
  display_name: "اكتب اسم المشرف (حتى 60 حرفاً)",
  role: "اختر الدور: مشرف أو مندوب",
  staff: "الحساب غير صحيح",
  date: "التاريخ غير صحيح",
  confirm: "اكتب اسم المستخدم كما هو للتأكيد",
} as const;

export const staffIdSchema = z.uuid({ error: USER_MESSAGES.staff });

const usernameSchema = z
  .string({ error: USER_MESSAGES.username })
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.string().regex(/^[a-z0-9._-]{3,32}$/, { error: USER_MESSAGES.username }));

const permissionsSchema = z
  .array(z.enum(GRANTABLE_PERMISSIONS))
  .max(GRANTABLE_PERMISSIONS.length)
  .transform((keys) => GRANTABLE_PERMISSIONS.filter((k) => keys.includes(k)));

export const createStaffSchema = z.object({
  username: usernameSchema,
  display_name: z
    .string({ error: USER_MESSAGES.display_name })
    .transform((v) => v.trim())
    .pipe(z.string().min(1, { error: USER_MESSAGES.display_name }).max(60, { error: USER_MESSAGES.display_name })),
  role: z.enum(["supervisor", "agent"], { error: USER_MESSAGES.role }),
  mfa_required: z.boolean().default(false),
  permissions: permissionsSchema.default([]),
});
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const savePermissionsSchema = z.object({ staff_id: staffIdSchema, permissions: permissionsSchema });
export const setActiveSchema = z.object({ staff_id: staffIdSchema, active: z.boolean() });
export const setMfaRequiredSchema = z.object({ staff_id: staffIdSchema, required: z.boolean() });
export const staffTargetSchema = z.object({ staff_id: staffIdSchema });

/* ───────────── سجل النشاط ───────────── */

export const ACTIVITY_PAGE_SIZE = 50;
/** حد التصدير: صفوف CSV الواحدة */
export const ACTIVITY_EXPORT_LIMIT = 5000;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: USER_MESSAGES.date });

export interface ActivityFilters {
  /** معرّف الفاعل، أو null الكل */
  actor: string | null;
  /** نوع الكيان (requests، prices، staff …) */
  entity: string | null;
  /** بداية الفعل (action) مثل «price.» */
  action: string | null;
  /** YYYY-MM-DD بتوقيت الرياض، شاملة */
  from: string | null;
  to: string | null;
  page: number;
}

/** معاملات الرابط ← فلاتر صالحة (الخاطئ يُهمل) */
export function parseActivityQuery(params: Record<string, string | string[] | undefined>): ActivityFilters {
  const first = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").trim();
  const actor = z.uuid().safeParse(first(params.actor));
  const from = dateKey.safeParse(first(params.from));
  const to = dateKey.safeParse(first(params.to));
  const entity = /^[a-z_]{1,40}$/.test(first(params.entity)) ? first(params.entity) : null;
  const action = /^[a-z_.]{1,60}$/.test(first(params.action)) ? first(params.action) : null;
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(first(params.page))) || 1));
  return { actor: actor.success ? actor.data : null, entity, action, from: from.success ? from.data : null, to: to.success ? to.data : null, page };
}

export function firstUserIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  return { message: issue?.message ?? USER_MESSAGES.invalid, field: typeof issue?.path?.[0] === "string" ? issue.path[0] : null };
}
