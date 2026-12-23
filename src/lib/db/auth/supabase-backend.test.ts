/**
 * خلفية Supabase بعميل مقلّد: صيغة الجوال +9665…، وقناة الكود، وترجمة أخطاء Auth (الكود الخطأ أو المنتهي،
 * وحد المحاولات، وكلمة المرور نفسها)، وActor من رمز الدخول العائد، والعامل غير المؤكد يُحذف قبل التسجيل.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  mfa: { listFactors: vi.fn(), unenroll: vi.fn(), enroll: vi.fn(), challengeAndVerify: vi.fn() },
}));
vi.mock("../supabase/clients", () => ({ serverClient: async () => ({ auth }) }));
vi.mock("../exec", () => ({ sessionExecutor: async () => ({ driver: "supabase" }) }));

import { e164, otpChannel, supabasePhoneBackend, supabaseStaffBackend } from "./supabase-backend";

const NOW = 1_800_000_000;
function jwt(claims: Record<string, unknown>): string {
  return `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
}

beforeEach(() => {
  for (const fn of [auth.signInWithOtp, auth.verifyOtp, auth.signInWithPassword, auth.updateUser, auth.signOut]) fn.mockReset();
  for (const fn of Object.values(auth.mfa)) fn.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("الجوال والقناة", () => {
  it("05xxxxxxxx ← +9665xxxxxxxx، والقناة sms إلا إذا طُلب واتساب", () => {
    expect(e164("0500000001")).toBe("+966500000001");
    expect(otpChannel({})).toBe("sms");
    expect(otpChannel({ SUPABASE_OTP_CHANNEL: "whatsapp" })).toBe("whatsapp");
  });
});

describe("دخول العميل", () => {
  it("الإرسال بالقناة، و429 حد محاولات، وغيره خطأ", async () => {
    vi.stubEnv("SUPABASE_OTP_CHANNEL", "whatsapp");
    const backend = supabasePhoneBackend();
    auth.signInWithOtp.mockResolvedValueOnce({ error: null });
    expect(await backend.sendOtp("0500000001")).toEqual({ ok: true, channel: "whatsapp" });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ phone: "+966500000001", options: { channel: "whatsapp", shouldCreateUser: true } });
    auth.signInWithOtp.mockResolvedValueOnce({ error: { status: 429, code: "over_sms_send_rate_limit" } });
    expect(await backend.sendOtp("0500000001")).toEqual({ ok: false, reason: "rate_limited" });
    auth.signInWithOtp.mockResolvedValueOnce({ error: { status: 400, code: "sms_send_failed" } });
    expect(await backend.sendOtp("0500000001")).toEqual({ ok: false, reason: "error" });
    expect(backend.isTestNumber("0500000001")).toBe(false);
  });

  it("التحقق: المنتهي أو الخطأ «wrong»، والصحيح Actor من الرمز", async () => {
    const backend = supabasePhoneBackend();
    auth.verifyOtp.mockResolvedValueOnce({ data: { session: null }, error: { status: 403, code: "otp_expired" } });
    expect(await backend.verifyOtp("0500000001", "111111")).toEqual({ ok: false, reason: "wrong" });
    auth.verifyOtp.mockResolvedValueOnce({ data: { session: null }, error: { status: 500, code: "unexpected_failure" } });
    expect(await backend.verifyOtp("0500000001", "111111")).toEqual({ ok: false, reason: "error" });
    auth.verifyOtp.mockResolvedValueOnce({
      data: { session: { access_token: jwt({ sub: "u1", role: "authenticated", aal: "aal1", iat: NOW, phone: "966500000001", amr: [{ method: "otp", timestamp: NOW }] }) } },
      error: null,
    });
    expect(await backend.verifyOtp("0500000001", "123456")).toEqual({
      ok: true,
      actor: { role: "authenticated", sub: "u1", aal: "aal1", iat: NOW, phone: "966500000001" },
    });
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ phone: "+966500000001", token: "123456", type: "sms" });
  });

  it("الخروج بنطاق هذا الجهاز", async () => {
    auth.signOut.mockResolvedValue({ error: null });
    await supabasePhoneBackend().signOut();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});

describe("دخول الموظفين", () => {
  it("كلمة المرور: الخطأ null، والصحيحة Actor وأوقات الجلسة", async () => {
    const backend = supabaseStaffBackend();
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error: { status: 400, code: "invalid_credentials" } });
    expect(await backend.signInWithPassword("moath@staff.trustdrive.invalid", "x")).toBeNull();
    auth.signInWithPassword.mockResolvedValueOnce({
      data: { session: { access_token: jwt({ sub: "s1", role: "authenticated", aal: "aal1", iat: NOW, email: "moath@staff.trustdrive.invalid", amr: [{ method: "password", timestamp: NOW }] }) } },
      error: null,
    });
    expect(await backend.signInWithPassword("moath@staff.trustdrive.invalid", "y")).toEqual({
      actor: { role: "authenticated", sub: "s1", aal: "aal1", iat: NOW, email: "moath@staff.trustdrive.invalid" },
      times: { aal: "aal1", iat: NOW, authTime: NOW },
    });
  });

  it("تغيير كلمة المرور: نفس الحالية والضعيفة برسالتيهما", async () => {
    const backend = supabaseStaffBackend();
    const actor = { role: "authenticated" as const, sub: "s1" };
    auth.updateUser.mockResolvedValueOnce({ error: { code: "same_password" } });
    expect(await backend.updatePassword(actor, "x")).toEqual({ ok: false, reason: "same" });
    auth.updateUser.mockResolvedValueOnce({ error: { code: "weak_password" } });
    expect(await backend.updatePassword(actor, "x")).toEqual({ ok: false, reason: "weak" });
    auth.updateUser.mockResolvedValueOnce({ error: null });
    expect(await backend.updatePassword(actor, "x")).toEqual({ ok: true });
  });

  it("التسجيل يحذف العامل غير المؤكد أولاً، والتحقق يعيد جلسة aal2", async () => {
    const backend = supabaseStaffBackend();
    const actor = { role: "authenticated" as const, sub: "s1" };
    auth.mfa.listFactors.mockResolvedValue({
      data: { all: [{ id: "f-old", factor_type: "totp", status: "unverified" }, { id: "p1", factor_type: "phone", status: "verified" }] },
      error: null,
    });
    auth.mfa.enroll.mockResolvedValue({ data: { id: "f-new", type: "totp", totp: { uri: "otpauth://totp/TrustDrive:moath?secret=ABC", secret: "ABC", qr_code: "" } }, error: null });
    expect(await backend.enrollTotp(actor, "moath")).toEqual({ factorId: "f-new", uri: "otpauth://totp/TrustDrive:moath?secret=ABC", secret: "ABC" });
    expect(auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: "f-old" });
    expect(auth.mfa.enroll).toHaveBeenCalledWith({ factorType: "totp", issuer: "TrustDrive", friendlyName: "moath" });
    expect(await backend.totpFactors(actor)).toEqual([{ id: "f-old", status: "unverified" }]);

    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ data: null, error: { code: "mfa_verification_failed" } });
    expect(await backend.verifyTotp(actor, "f-new", "000000")).toBeNull();
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ data: { access_token: jwt({ sub: "s1", role: "authenticated", aal: "aal2", iat: NOW + 5 }) }, error: null });
    expect(await backend.verifyTotp(actor, "f-new", "123456")).toEqual({ role: "authenticated", sub: "s1", aal: "aal2", iat: NOW + 5 });
  });
});
