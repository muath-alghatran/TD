/**
 * مخططات zod لمدخلات الدخول (خطة v3.0 §8: كل Server Action تتحقق من مدخلاتها في الخادم أولاً).
 * الرسائل عربية قصيرة تظهر في النموذج كما هي. بلا server-only: المتصفح يقدر يستعملها للتحقق المبكر.
 */
import { z } from "zod";
import { isSaudiMobile, normalizePhone } from "@/lib/domain/address";
import { OTP_LENGTH, TOTP_LENGTH, USERNAME_PATTERN, normalizeUsername } from "@/lib/db/auth/constants";
import { CUSTOMER_MESSAGES, STAFF_MESSAGES } from "@/lib/db/auth/messages";

/** أرقام عربية أو فارسية ← لاتينية، وبلا مسافات */
export function latinDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, "");
}

/* ───────────── العميل ───────────── */

export const customerNameSchema = z
  .string({ error: CUSTOMER_MESSAGES.name })
  .trim()
  .min(2, { error: CUSTOMER_MESSAGES.name })
  .max(60, { error: CUSTOMER_MESSAGES.name });

/** الجوال كما يكتبه العميل ← 05xxxxxxxx */
export const customerPhoneSchema = z
  .string({ error: CUSTOMER_MESSAGES.phone })
  .max(30, { error: CUSTOMER_MESSAGES.phone })
  .transform((v) => normalizePhone(v))
  .refine(isSaudiMobile, { error: CUSTOMER_MESSAGES.phone });

export const otpCodeSchema = z
  .string({ error: CUSTOMER_MESSAGES.codeIncomplete })
  .max(20)
  .transform(latinDigits)
  .refine((v) => new RegExp(`^\\d{${OTP_LENGTH}}$`).test(v), { error: CUSTOMER_MESSAGES.codeIncomplete });

export const sendCodeSchema = z.object({
  name: customerNameSchema,
  phone: customerPhoneSchema,
});
export type SendCodeInput = z.input<typeof sendCodeSchema>;

/**
 * سيارة من «كراجي» الضيف (src/lib/garage.ts: GaragedVehicle) تُرفع لحسابه عند الدخول بنفس معرّفها.
 * الحقول بحدود، والزائد يُهمل. السيارة التي لا تطابق تُترك على الجهاز ولا تُفشل الدخول.
 */
export const garageVehicleSchema = z.object({
  id: z.uuid(),
  make: z.string().trim().max(60).default(""),
  model: z.string().trim().max(60).default(""),
  year: z.number().int().min(0).max(2100).default(0),
  trim: z.string().trim().max(60).default(""),
  vin: z.string().trim().max(32).default(""),
  generationId: z.string().trim().max(80).optional(),
  generationLabel: z.string().trim().max(40).optional(),
  slug: z.string().trim().max(80).optional(),
  plate: z.string().trim().max(40).default(""),
});
export type GarageVehicleInput = z.output<typeof garageVehicleSchema>;

/** أقصى عدد سيارات تُرفع في الدخول */
export const MAX_GARAGE_UPLOAD = 20;

/** يقبل المصفوفة ويترك ما لا يطابق — كراجي على الجهاز لا تمنع الدخول */
export function parseGarage(input: unknown): GarageVehicleInput[] {
  if (!Array.isArray(input)) return [];
  const out: GarageVehicleInput[] = [];
  for (const item of input.slice(0, MAX_GARAGE_UPLOAD)) {
    const parsed = garageVehicleSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

export const verifyCodeSchema = z.object({
  name: customerNameSchema,
  phone: customerPhoneSchema,
  code: otpCodeSchema,
  garage: z.array(z.unknown()).max(MAX_GARAGE_UPLOAD).optional().transform(parseGarage),
});
export type VerifyCodeInput = z.input<typeof verifyCodeSchema>;

/* ───────────── الموظفون ───────────── */

export const usernameSchema = z
  .string({ error: STAFF_MESSAGES.username })
  .max(64, { error: STAFF_MESSAGES.username })
  .transform(normalizeUsername)
  .refine((v) => USERNAME_PATTERN.test(v), { error: STAFF_MESSAGES.username });

export const loginPasswordSchema = z
  .string({ error: STAFF_MESSAGES.password })
  .min(1, { error: STAFF_MESSAGES.password })
  .max(200, { error: STAFF_MESSAGES.invalid });

/** مسار الرجوع بعد الدخول: داخل اللوحة فقط، بلا روابط خارجية */
export function safeAdminNext(next: unknown): string {
  if (typeof next !== "string") return "/admin";
  if (!next.startsWith("/admin") || next.startsWith("//") || next.includes("\\")) return "/admin";
  if (/^\/admin\/(login|password|mfa)(\/|\?|$)/.test(next)) return "/admin";
  if (next !== "/admin" && !next.startsWith("/admin/") && !next.startsWith("/admin?")) return "/admin";
  return next.slice(0, 500);
}

export const staffSignInSchema = z.object({
  username: usernameSchema,
  password: loginPasswordSchema,
  next: z.unknown().optional().transform(safeAdminNext),
});

/** كلمة المرور الجديدة: 10 أحرف على الأقل، وفيها حرف ورقم */
export const newPasswordSchema = z
  .string({ error: STAFF_MESSAGES.newPassword })
  .min(10, { error: STAFF_MESSAGES.newPassword })
  .max(128, { error: STAFF_MESSAGES.newPassword })
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), { error: STAFF_MESSAGES.newPassword });

export const changePasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirm: z.string().max(128),
    next: z.unknown().optional().transform(safeAdminNext),
  })
  .refine((v) => v.password === v.confirm, { error: STAFF_MESSAGES.mismatch, path: ["confirm"] });

export const totpCodeSchema = z
  .string({ error: STAFF_MESSAGES.totpIncomplete })
  .max(20)
  .transform(latinDigits)
  .refine((v) => new RegExp(`^\\d{${TOTP_LENGTH}}$`).test(v), { error: STAFF_MESSAGES.totpIncomplete });

export const verifyMfaSchema = z.object({
  /** عامل التسجيل الجديد، أو فارغ للتحدي بالعامل المسجّل */
  factorId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  code: totpCodeSchema,
  next: z.unknown().optional().transform(safeAdminNext),
});

export const staffIdSchema = z.uuid();

/** أول رسالة خطأ من نتيجة safeParse، مع اسم الحقل */
export function firstIssue(error: z.ZodError): { message: string; field: string | null } {
  const issue = error.issues[0];
  return { message: issue?.message ?? "مدخلات غير صحيحة.", field: typeof issue?.path?.[0] === "string" ? issue.path[0] : null };
}
