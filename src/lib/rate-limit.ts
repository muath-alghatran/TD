/**
 * حد المحاولات للنماذج العامة وطلب كود الدخول ودخول الموظفين (برومت v3.0 §4.7، وخطة v3.0 §2.6):
 * العدّ في القاعدة بدالة check_rate_limit (نوافذ ثابتة بحدود ثابتة لكل نطاق)، وهذا الملف يحدد الموضوع
 * (الجوال أو عنوان الجهاز) ومتى يُتخطى.
 *
 * النطاقات وحدودها في القاعدة: otp_phone (5 في الساعة لكل جوال)، otp_ip (20 في الساعة لكل عنوان)،
 * public_form (10 كل 10 دقائق)، staff_login (10 كل 15 دقيقة).
 *
 * يُتخطى العدّ في حالتين فقط:
 * - العنوان غير معروف أو محلي (التطوير المحلي واختبارات المتصفح على جهاز واحد)، فحد العنوان لا يعني شيئاً.
 * - أرقام الاختبار في المشغّل المحلي، فاختبارات المتصفح تدخل بها مرات كثيرة.
 * وعند تعذّر القاعدة يُرفض الطلب (لا عدّ = لا مرور).
 */
import type { Executor } from "@/lib/db/exec/types";
import type { RpcArgs } from "@/lib/db/types";

export type RateScope = RpcArgs<"check_rate_limit">["p_scope"];

export interface RateLimiter {
  /** true = مسموح (ضمن الحد)، false = تجاوز الحد */
  allow(scope: RateScope, subject: string): Promise<boolean>;
}

/** عنوان الجهاز من ترويسات الطلب: x-real-ip ثم أول x-forwarded-for (Vercel يضعهما)، وإلا null */
export function clientIp(headers: Pick<Headers, "get">): string | null {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded ? forwarded.slice(0, 64) : null;
}

/** عنوان لا معنى لحده: غير معروف، أو الجهاز نفسه (التطوير المحلي واختبارات المتصفح) */
export function isLocalIp(ip: string | null | undefined): boolean {
  if (!ip) return true;
  const v = ip.replace(/^::ffff:/, "");
  return v === "::1" || v === "localhost" || v.startsWith("127.");
}

/** المحدِّد فوق المنفّذ: كل نداء يسجّل محاولة ويعيد هل هي ضمن الحد */
export function dbRateLimiter(db: Executor): RateLimiter {
  return {
    async allow(scope, subject) {
      try {
        return await db.rpc("check_rate_limit", { p_scope: scope, p_subject: subject.slice(0, 200) });
      } catch (error) {
        console.error("[rate-limit] تعذّر العدّ، يُرفض الطلب", scope, error instanceof Error ? error.message : error);
        return false;
      }
    },
  };
}

/** محدِّد يسمح بكل شيء — للاختبارات وللمسارات المعفاة */
export const allowAll: RateLimiter = { allow: async () => true };

export interface OtpRateInput {
  phone: string;
  ip: string | null;
  /** رقم من أرقام الاختبار في المشغّل المحلي: لا يُعدّ بالجوال */
  testNumber?: boolean;
}

/** طلب كود الدخول: 5 في الساعة لكل جوال، و20 في الساعة لكل عنوان */
export async function allowOtpSend(limiter: RateLimiter, input: OtpRateInput): Promise<boolean> {
  if (!input.testNumber && !(await limiter.allow("otp_phone", input.phone))) return false;
  if (!isLocalIp(input.ip) && !(await limiter.allow("otp_ip", `send:${input.ip}`))) return false;
  return true;
}

/** محاولة الكود: 10 كل 10 دقائق لكل جوال، و20 في الساعة لكل عنوان */
export async function allowOtpVerify(limiter: RateLimiter, input: OtpRateInput): Promise<boolean> {
  if (!input.testNumber && !(await limiter.allow("public_form", `otp_verify:${input.phone}`))) return false;
  if (!isLocalIp(input.ip) && !(await limiter.allow("otp_ip", `verify:${input.ip}`))) return false;
  return true;
}

/** دخول الموظفين: 10 كل ربع ساعة لكل عنوان (والقفل بعد 5 محاولات خاطئة لكل حساب في القاعدة) */
export async function allowStaffLogin(limiter: RateLimiter, ip: string | null): Promise<boolean> {
  if (isLocalIp(ip)) return true;
  return limiter.allow("staff_login", `ip:${ip}`);
}

/** نموذج عام (للوكلاء التالين: الإرجاع، التقييم، الطلب المفقود…): 10 كل 10 دقائق لكل عنوان ونموذج */
export async function allowPublicForm(limiter: RateLimiter, form: string, ip: string | null): Promise<boolean> {
  if (isLocalIp(ip)) return true;
  return limiter.allow("public_form", `${form}:${ip}`);
}
