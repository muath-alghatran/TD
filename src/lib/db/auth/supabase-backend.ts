import "server-only";
/**
 * الدخول على Supabase Auth: Phone OTP للعميل (+9665…، والكود 6 أرقام؛ في التجربة أرقام اختبار
 * يضبطها المالك في لوحة Supabase)، وsignInWithPassword للموظف بالبريد الاصطناعي، وMFA TOTP بـ aal2.
 * الجلسة كوكيز @supabase/ssr يكتبها serverClient داخل Server Action، فالمنفّذ بعدها يقرأ الجلسة الجديدة.
 *
 * قناة الكود من SUPABASE_OTP_CHANNEL (sms أو whatsapp، والافتراضي sms): واتساب في Supabase يحتاج مزود
 * Twilio، والرسالة النصية تعمل مع أي مزود وأرقام الاختبار لا يُرسل لها شيء أصلاً.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { serviceExecutor, sessionExecutor } from "../exec";
import type { Actor, Executor } from "../exec/types";
import { serverClient } from "../supabase/clients";
import { actorFromClaims, decodeJwtPayload, type AuthenticatedActor, type SessionTimes } from "./access";
import { TOTP_ISSUER } from "./constants";
import type { PhoneAuthBackend } from "./customer-flow";
import type { StaffAuthBackend, TotpFactor } from "./staff-flow";
import type { OtpChannel } from "./types";

/** 05xxxxxxxx ← +9665xxxxxxxx (صيغة E.164 التي يطلبها Supabase) */
export function e164(phone: string): string {
  return `+966${phone.replace(/^0/, "")}`;
}

export function otpChannel(env: Readonly<Record<string, string | undefined>> = process.env): Exclude<OtpChannel, "test"> {
  return env.SUPABASE_OTP_CHANNEL?.trim() === "whatsapp" ? "whatsapp" : "sms";
}

interface AuthErrorLike {
  status?: number;
  code?: string;
  message?: string;
}

function isRateLimited(error: AuthErrorLike | null | undefined): boolean {
  return error?.status === 429 || /rate_limit/.test(error?.code ?? "");
}

/** Actor وأوقات الجلسة من رمز الدخول الذي أعاده Supabase للتو */
function sessionFromToken(token: string | undefined): { actor: AuthenticatedActor; times: SessionTimes } | null {
  const { actor, times } = actorFromClaims(decodeJwtPayload(token));
  return actor.role === "authenticated" && times ? { actor, times } : null;
}

async function client(): Promise<SupabaseClient> {
  return (await serverClient()) as SupabaseClient;
}

/** في Supabase المنفّذ دائماً بجلسة الطلب الحالي (الكوكيز، وما كتبه الدخول للتو) */
async function executorFor(_actor: Actor): Promise<Executor> {
  return sessionExecutor();
}

async function signOut(): Promise<void> {
  const supabase = await client();
  await supabase.auth.signOut({ scope: "local" });
}

export function supabasePhoneBackend(): PhoneAuthBackend {
  return {
    // أرقام الاختبار في لوحة Supabase لا يعرفها الموقع: كل رقم يُعدّ بالحد
    isTestNumber: () => false,
    async sendOtp(phone) {
      const supabase = await client();
      const channel = otpChannel();
      const { error } = await supabase.auth.signInWithOtp({ phone: e164(phone), options: { channel, shouldCreateUser: true } });
      if (!error) return { ok: true, channel };
      console.error("[auth] تعذّر إرسال الكود", error.status, error.code);
      return { ok: false, reason: isRateLimited(error) ? "rate_limited" : "error" };
    },
    async verifyOtp(phone, code) {
      const supabase = await client();
      const { data, error } = await supabase.auth.verifyOtp({ phone: e164(phone), token: code, type: "sms" });
      if (error || !data.session) {
        if (isRateLimited(error)) return { ok: false, reason: "rate_limited" };
        // otp_expired: الكود خطأ أو انتهت مدته — نفس الرسالة للعميل
        return { ok: false, reason: error && error.status && error.status >= 500 ? "error" : "wrong" };
      }
      const opened = sessionFromToken(data.session.access_token);
      return opened ? { ok: true, actor: opened.actor } : { ok: false, reason: "error" };
    },
    executorFor,
    signOut,
  };
}

export function supabaseStaffBackend(): StaffAuthBackend {
  return {
    async signInWithPassword(email, password) {
      const supabase = await client();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) return null;
      return sessionFromToken(data.session.access_token);
    },

    async updatePassword(_actor, password) {
      const supabase = await client();
      const { error } = await supabase.auth.updateUser({ password });
      if (!error) return { ok: true };
      if (error.code === "same_password") return { ok: false, reason: "same" };
      if (error.code === "weak_password") return { ok: false, reason: "weak" };
      console.error("[auth] تعذّر تغيير كلمة المرور", error.status, error.code);
      return { ok: false, reason: "error" };
    },

    signOut,
    executorFor,
    serviceExecutor: async () => serviceExecutor(),

    async totpFactors(): Promise<TotpFactor[]> {
      const supabase = await client();
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error || !data) throw error ?? new Error("listFactors");
      return data.all.filter((f) => f.factor_type === "totp").map((f) => ({ id: f.id, status: f.status === "verified" ? "verified" : "unverified" }));
    },

    async enrollTotp(_actor, label) {
      const supabase = await client();
      // العامل غير المؤكد من محاولة سابقة يُحذف، فلا يتعارض الاسم
      const { data: listed } = await supabase.auth.mfa.listFactors();
      for (const f of listed?.all ?? []) {
        if (f.factor_type === "totp" && f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: TOTP_ISSUER, friendlyName: label });
      if (error || !data || data.type !== "totp") throw error ?? new Error("enroll");
      return { factorId: data.id, uri: data.totp.uri, secret: data.totp.secret };
    },

    async verifyTotp(_actor, factorId, code) {
      const supabase = await client();
      const { data, error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (error || !data) return null;
      return sessionFromToken(data.access_token)?.actor ?? null;
    },
  };
}
