/**
 * دخول العميل بالجوال (برومت v3.0 §3 «الدخول» و§4.1): إرسال الكود ثم التحقق ثم صف العميل
 * (ensure_customer بالاسم) ثم رفع «كراجي» الضيف لحسابه. منطق واحد للمشغّلين: الفرق كله في
 * PhoneAuthBackend (Supabase Phone OTP، أو أرقام الاختبار المحلية)، فيُختبر بخلفية مقلّدة.
 */
import type { GarageVehicleInput } from "@/lib/validation/auth";
import { allowOtpSend, allowOtpVerify, type RateLimiter } from "@/lib/rate-limit";
import { toDbError } from "../errors";
import type { Executor } from "../exec/types";
import type { CustomersRow } from "../types";
import type { AuthenticatedActor } from "./access";
import { RESEND_SECONDS } from "./constants";
import { uploadGuestGarage } from "./garage";
import { CUSTOMER_MESSAGES } from "./messages";
import type { ClientCustomer, OtpChannel, SendCodeResult, VerifyCodeResult } from "./types";

export type SendOtpOutcome = { ok: true; channel: OtpChannel } | { ok: false; reason: "test_numbers_only" | "rate_limited" | "error" };

export type VerifyOtpOutcome = { ok: true; actor: AuthenticatedActor } | { ok: false; reason: "wrong" | "rate_limited" | "error" };

/** ما يختلف بين المشغّلين في دخول العميل */
export interface PhoneAuthBackend {
  /** رقم من أرقام الاختبار المحلية (لا يُعدّ بحد الجوال) */
  isTestNumber(phone: string): boolean;
  /** يرسل الكود إلى 05xxxxxxxx */
  sendOtp(phone: string): Promise<SendOtpOutcome>;
  /** يتحقق من الكود ويفتح الجلسة (يكتب الكوكي) */
  verifyOtp(phone: string, code: string): Promise<VerifyOtpOutcome>;
  /** منفّذ بجلسة هذا الحساب */
  executorFor(actor: AuthenticatedActor): Promise<Executor>;
  signOut(): Promise<void>;
}

export function toClientCustomer(row: Pick<CustomersRow, "id" | "name" | "phone">): ClientCustomer {
  return { id: row.id, name: row.name ?? "", phone: row.phone };
}

export async function sendCustomerCode(
  backend: PhoneAuthBackend,
  limiter: RateLimiter,
  input: { phone: string },
  ip: string | null,
): Promise<SendCodeResult> {
  const testNumber = backend.isTestNumber(input.phone);
  if (!(await allowOtpSend(limiter, { phone: input.phone, ip, testNumber }))) {
    return { ok: false, error: CUSTOMER_MESSAGES.sendLimited };
  }
  const sent = await backend.sendOtp(input.phone);
  if (!sent.ok) {
    if (sent.reason === "test_numbers_only") return { ok: false, error: CUSTOMER_MESSAGES.testNumbersOnly, field: "phone" };
    if (sent.reason === "rate_limited") return { ok: false, error: CUSTOMER_MESSAGES.sendLimited };
    return { ok: false, error: CUSTOMER_MESSAGES.sendFailed };
  }
  return { ok: true, phone: input.phone, channel: sent.channel, resendAfter: RESEND_SECONDS };
}

export async function verifyCustomerCode(
  backend: PhoneAuthBackend,
  limiter: RateLimiter,
  input: { name: string; phone: string; code: string; garage: readonly GarageVehicleInput[] },
  ip: string | null,
): Promise<VerifyCodeResult> {
  const testNumber = backend.isTestNumber(input.phone);
  if (!(await allowOtpVerify(limiter, { phone: input.phone, ip, testNumber }))) {
    return { ok: false, error: CUSTOMER_MESSAGES.verifyLimited };
  }
  const verified = await backend.verifyOtp(input.phone, input.code);
  if (!verified.ok) {
    if (verified.reason === "wrong") return { ok: false, error: CUSTOMER_MESSAGES.code, wrong: true, field: "code" };
    if (verified.reason === "rate_limited") return { ok: false, error: CUSTOMER_MESSAGES.verifyLimited };
    return { ok: false, error: CUSTOMER_MESSAGES.failed };
  }

  const db = await backend.executorFor(verified.actor);
  let customer: CustomersRow;
  try {
    customer = await db.rpc("ensure_customer", { p_name: input.name });
  } catch (error) {
    // حساب بلا جوال صالح أو حساب موظف: لا جلسة عميل
    await backend.signOut();
    const e = toDbError(error);
    console.error("[auth] تعذّر صف العميل", e.code, String(e.dbMessage));
    return { ok: false, error: CUSTOMER_MESSAGES.failed };
  }
  const garageUploaded = await uploadGuestGarage(db, customer.id, input.garage);
  return { ok: true, customer: toClientCustomer(customer), garageUploaded };
}
