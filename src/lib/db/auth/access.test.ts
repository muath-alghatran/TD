/**
 * حالة جلسة الموظف ومطالبات JWT: الترتيب (معطّل، أُخرج، تطبيق التحقق، كلمة المرور)، ووقت الدخول من amr
 * لا iat وحده (الرمز المتجدد بعد «أخرجه من كل الأجهزة» لا يمر)، والصلاحيات الفعلية، والجلسة من الصفوف.
 */
import { describe, expect, it } from "vitest";
import type { CustomersRow, StaffRow } from "../types";
import { actorFromClaims, authTimeFromAmr, decodeJwtPayload, effectivePermissions, staffGate, timesFromActor, type SessionTimes } from "./access";
import { buildSession, can } from "./session-model";

const NOW = 1_800_000_000;

function staff(overrides: Partial<StaffRow> = {}): StaffRow {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    username: "sup",
    display_name: "مشرف",
    role: "supervisor",
    active: true,
    must_change_password: false,
    mfa_required: false,
    sessions_revoked_at: null,
    failed_attempts: 0,
    locked_until: null,
    last_login_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

const times = (aal: "aal1" | "aal2", iat = NOW, authTime: number | null = null): SessionTimes => ({ aal, iat, authTime });

describe("staffGate", () => {
  it("المعطّل قبل كل شيء", () => {
    expect(staffGate(staff({ active: false }), times("aal2"))).toBe("inactive");
  });

  it("الجلسة الصادرة قبل «أخرجه من كل الأجهزة» لا تصل، والتالية تصل", () => {
    const revokedAt = new Date((NOW + 10) * 1000).toISOString();
    expect(staffGate(staff({ sessions_revoked_at: revokedAt }), times("aal1", NOW))).toBe("revoked");
    expect(staffGate(staff({ sessions_revoked_at: revokedAt }), times("aal1", NOW + 20))).toBe("ok");
  });

  it("الرمز المتجدد (iat جديد) لجلسة بدأت قبل الإخراج: يُحكم بوقت الدخول من amr", () => {
    const revokedAt = new Date((NOW + 10) * 1000).toISOString();
    expect(staffGate(staff({ sessions_revoked_at: revokedAt }), times("aal1", NOW + 3600, NOW))).toBe("revoked");
  });

  it("القائد ومن فُرض عليه: تطبيق التحقق قبل كلمة المرور", () => {
    expect(staffGate(staff({ role: "leader", mfa_required: true }), times("aal1"))).toBe("mfa");
    expect(staffGate(staff({ mfa_required: true, must_change_password: true }), times("aal1"))).toBe("mfa");
    expect(staffGate(staff({ mfa_required: true, must_change_password: true }), times("aal2"))).toBe("password");
    expect(staffGate(staff({ role: "leader", mfa_required: true }), times("aal2"))).toBe("ok");
  });

  it("مشرف بلا تطبيق مفروض وبكلمة مرور مؤقتة", () => {
    expect(staffGate(staff({ must_change_password: true }), times("aal1"))).toBe("password");
    expect(staffGate(staff(), times("aal1"))).toBe("ok");
  });
});

describe("الصلاحيات الفعلية", () => {
  it("القائد كلها بـ aal2، ولا شيء بـ aal1", () => {
    const leader = staff({ role: "leader", mfa_required: true });
    expect(effectivePermissions(leader, [], times("aal2"))).toEqual(expect.arrayContaining(["approve", "refund", "prices", "costs", "users", "settings"]));
    expect(effectivePermissions(leader, [], times("aal1"))).toEqual([]);
  });

  it("المشرف الممنوح من القابلة للمنح فقط، وغير القابل يُهمل", () => {
    expect(effectivePermissions(staff(), ["approve", "ship", "prices"], times("aal1"))).toEqual(["approve", "ship"]);
    expect(effectivePermissions(staff({ mfa_required: true }), ["approve"], times("aal1"))).toEqual([]);
    expect(effectivePermissions(staff({ active: false }), ["approve"], times("aal2"))).toEqual([]);
  });
});

describe("مطالبات JWT", () => {
  it("المطالبات ← Actor وأوقات الجلسة، ووقت الدخول أقدم amr", () => {
    const { actor, times: t } = actorFromClaims({
      sub: "u1",
      role: "authenticated",
      aal: "aal2",
      iat: NOW + 100,
      session_id: "s1",
      email: "moath@staff.trustdrive.invalid",
      phone: "",
      amr: [
        { method: "totp", timestamp: NOW + 50 },
        { method: "password", timestamp: NOW },
      ],
    });
    expect(actor).toEqual({ role: "authenticated", sub: "u1", aal: "aal2", iat: NOW + 100, session_id: "s1", email: "moath@staff.trustdrive.invalid" });
    expect(t).toEqual({ aal: "aal2", iat: NOW + 100, authTime: NOW });
  });

  it("بلا sub أو مجهول أو anon ← زائر", () => {
    expect(actorFromClaims(null).actor).toEqual({ role: "anon" });
    expect(actorFromClaims({ role: "anon" }).actor).toEqual({ role: "anon" });
    expect(actorFromClaims({ sub: "u", role: "authenticated", is_anonymous: true }).actor).toEqual({ role: "anon" });
  });

  it("amr الفارغ أو التالف ← null", () => {
    expect(authTimeFromAmr(undefined)).toBeNull();
    expect(authTimeFromAmr([{ method: "password" }])).toBeNull();
  });

  it("حمولة الرمز بلا تحقق (للرمز العائد للتو)، والتالف null", () => {
    const payload = Buffer.from(JSON.stringify({ sub: "u2", role: "authenticated", aal: "aal1", iat: NOW })).toString("base64url");
    expect(decodeJwtPayload(`h.${payload}.sig`)).toMatchObject({ sub: "u2", iat: NOW });
    expect(decodeJwtPayload("not-a-jwt")).toBeNull();
    expect(decodeJwtPayload(`h.${Buffer.from("{bad").toString("base64url")}.s`)).toBeNull();
  });

  it("الجلسة المحلية: iat هو وقت الدخول", () => {
    expect(timesFromActor({ role: "authenticated", sub: "u", aal: "aal2", iat: NOW })).toEqual({ aal: "aal2", iat: NOW, authTime: null });
  });
});

describe("buildSession", () => {
  const actor = { role: "authenticated" as const, sub: "00000000-0000-4000-8000-000000000001", aal: "aal1" as const, iat: NOW };
  const customer: CustomersRow = {
    id: actor.sub,
    phone: "0500000001",
    name: "سعد",
    blocked: false,
    blocked_reason: null,
    order_messages_consent_at: null,
    order_messages_consent_text: null,
    marketing_consent: false,
    marketing_consent_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  };

  it("زائر بلا جلسة، وحساب بلا صف زائر (لا يصل لشيء)", () => {
    expect(buildSession({ role: "anon" }, null, { staff: null, granted: [], customer: null })).toMatchObject({ kind: "anon", aal: null, ended: null });
    expect(buildSession(actor, times("aal1"), { staff: null, granted: [], customer: null })).toMatchObject({ kind: "anon" });
  });

  it("عميل بصفه", () => {
    const s = buildSession(actor, times("aal1"), { staff: null, granted: [], customer });
    expect(s).toMatchObject({ kind: "customer", aal: "aal1", customer: { phone: "0500000001" } });
    expect(can(s, "approve")).toBe(false);
  });

  it("موظف بحالته وصلاحياته، والمعطّل والمُخرج زائر بسببه", () => {
    const s = buildSession(actor, times("aal1"), { staff: staff(), granted: ["approve", "refund"], customer: null });
    expect(s).toMatchObject({ kind: "staff", staff: { gate: "ok", permissions: ["approve", "refund"], mfa_required: false } });
    expect(can(s, "refund")).toBe(true);
    expect(can(s, "prices")).toBe(false);

    const leader = buildSession(actor, times("aal1"), { staff: staff({ role: "leader", mfa_required: true }), granted: [], customer: null });
    expect(leader).toMatchObject({ kind: "staff", staff: { gate: "mfa", permissions: [] } });
    expect(can(leader, "approve")).toBe(false);

    expect(buildSession(actor, times("aal2"), { staff: staff({ active: false }), granted: [], customer: null })).toMatchObject({ kind: "anon", ended: "inactive" });
    const revoked = staff({ sessions_revoked_at: new Date((NOW + 5) * 1000).toISOString() });
    expect(buildSession(actor, times("aal1"), { staff: revoked, granted: [], customer: null })).toMatchObject({ kind: "anon", ended: "revoked" });
  });
});
