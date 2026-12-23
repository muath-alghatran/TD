/**
 * المشغّل والسطح والبيئة — من متغيرات البيئة وحدها (الخطة §8). بلا أسرار ولا server-only، فيقرؤه
 * proxy وشريط «بيئة تجربة» أيضاً. كل دالة تقبل كائن البيئة للاختبار، والافتراضي process.env.
 *
 * - المشغّل: DB_DRIVER=local|supabase، وبلا متغير: supabase إذا وُجد NEXT_PUBLIC_SUPABASE_URL
 *   وNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY، وإلا local (PGlite داخل العملية بنفس الترحيلات).
 * - السطح: APP_SURFACE=site|admin|both، وبلا متغير: site على Vercel، وboth محلياً (خادم واحد للاختبار).
 * - التجربة: كل بيئة غير إنتاج Vercel. والمحلي على Vercel = «القاعدة غير مربوطة».
 */
import type { DbDriver } from "./exec/types";

export type { DbDriver } from "./exec/types";

export type AppSurface = "site" | "admin" | "both";

export type DeploymentEnv = "production" | "preview" | "development" | "local";

type Env = Readonly<Record<string, string | undefined>>;

function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

/** رابط مشروع Supabase ومفتاحه العام، أو null إن لم يُربط */
export function supabasePublicEnv(env: Env = process.env): { url: string; publishableKey: string } | null {
  const url = read(env, "NEXT_PUBLIC_SUPABASE_URL");
  const publishableKey = read(env, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  return url && publishableKey ? { url: url.replace(/\/+$/, ""), publishableKey } : null;
}

/** مشروع Supabase مربوط بمتغيريه العامين */
export function dbConfigured(env: Env = process.env): boolean {
  return supabasePublicEnv(env) !== null;
}

/** local أو supabase. القيمة القديمة memory (الخطة §1) تعني local */
export function dbDriver(env: Env = process.env): DbDriver {
  const forced = read(env, "DB_DRIVER");
  if (forced === "supabase") return "supabase";
  if (forced === "local" || forced === "memory") return "local";
  return dbConfigured(env) ? "supabase" : "local";
}

export function onVercel(env: Env = process.env): boolean {
  return read(env, "VERCEL") === "1" || read(env, "VERCEL_ENV") !== undefined;
}

/** بيئة النشر من Vercel، وlocal خارجه */
export function deploymentEnv(env: Env = process.env): DeploymentEnv {
  const value = read(env, "VERCEL_ENV") ?? read(env, "NEXT_PUBLIC_VERCEL_ENV");
  return value === "production" || value === "preview" || value === "development" ? value : "local";
}

/** بيئة تجربة: كل ما ليس إنتاج Vercel (المعاينة والتطوير المحلي والاختبار) */
export function isTrial(env: Env = process.env): boolean {
  return deploymentEnv(env) !== "production";
}

export function appSurface(env: Env = process.env): AppSurface {
  const value = read(env, "APP_SURFACE");
  if (value === "site" || value === "admin" || value === "both") return value;
  return onVercel(env) ? "site" : "both";
}

/** داخل next build — المحتوى يُقرأ من البذرة مباشرة بلا PGlite حين لا Supabase */
export function isBuildPhase(env: Env = process.env): boolean {
  return read(env, "NEXT_PHASE") === "phase-production-build";
}

/** القاعدة المحلية تعمل على Vercel: البيانات مؤقتة في ذاكرة كل نسخة */
export function localDbUnlinked(env: Env = process.env): boolean {
  return dbDriver(env) === "local" && onVercel(env);
}

/**
 * القاعدة المحلية ممنوعة في إنتاج Vercel: فيها حسابات اختبار معروفة (fixtures.ts) وبياناتها في ذاكرة كل
 * نسخة. البناء يفشل في next.config.ts فتبقى النسخة السابقة منشورة، والقاعدة نفسها ترفض الإقلاع (instance.ts).
 */
export function localDbForbidden(env: Env = process.env): boolean {
  return dbDriver(env) === "local" && deploymentEnv(env) === "production";
}

export const LOCAL_DB_FORBIDDEN_MESSAGE =
  "القاعدة المحلية لا تعمل في إنتاج Vercel: اربط Supabase (NEXT_PUBLIC_SUPABASE_URL وNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY وSUPABASE_SECRET_KEY في بيئة Production) قبل النشر.";

export type TrialBanner = "hidden" | "trial" | "unlinked";

/**
 * شريط البيئة: مخفي في الإنتاج، و«بيئة تجربة» في غيره، و«القاعدة غير مربوطة» حين تعمل نسخة Vercel
 * بلا Supabase. يأخذ القيم العامة (NEXT_PUBLIC_*) لأن الشريط يُرسم داخل مكوّنات عميل أيضاً.
 */
export function trialBanner(input: { vercelEnv: string | undefined; supabaseUrl: string | undefined; supabaseKey: string | undefined }): TrialBanner {
  const vercelEnv = input.vercelEnv?.trim() || undefined;
  if (vercelEnv === "production") return "hidden";
  const linked = Boolean(input.supabaseUrl?.trim() && input.supabaseKey?.trim());
  return vercelEnv !== undefined && !linked ? "unlinked" : "trial";
}
