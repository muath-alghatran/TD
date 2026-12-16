import { describe, expect, it } from "vitest";
import {
  GRANTABLE_PERMISSIONS,
  hasPermission,
  isGrantable,
  isLeader,
  isSessionValid,
  LEADER_ONLY_PERMISSIONS,
  PERMISSIONS,
  permissionsOf,
  sanitizeGrants,
  type StaffPrincipal,
} from "./permissions";

const LEADER: StaffPrincipal = { role: "leader", active: true, mfa_required: true };
const SUPERVISOR: StaffPrincipal = { role: "supervisor", active: true, permissions: ["approve", "confirm_payment", "prices", "settings"] };
const AGENT: StaffPrincipal = { role: "agent", active: true, permissions: ["approve"] };
const AAL2 = { aal: "aal2", issued_at: "2026-12-16T10:00:00Z" };
const AAL1 = { aal: "aal1", issued_at: "2026-12-16T10:00:00Z" };

describe("قائمة الصلاحيات (الخطة 2.8)", () => {
  it("القابلة للمنح تسع، وغير القابلة خمس للقائد وحده", () => {
    expect(GRANTABLE_PERMISSIONS).toEqual(["approve", "confirm_payment", "cancel", "refund", "ship", "edit_content", "edit_catalog", "view_full_phone", "reports"]);
    expect(LEADER_ONLY_PERMISSIONS).toEqual(["prices", "costs", "fees", "users", "settings"]);
    expect(PERMISSIONS).toHaveLength(14);
    expect(PERMISSIONS.filter((p) => p.grantable).map((p) => p.key)).toEqual([...GRANTABLE_PERMISSIONS]);
    expect(PERMISSIONS.filter((p) => !p.grantable).map((p) => p.key)).toEqual([...LEADER_ONLY_PERMISSIONS]);
    expect(PERMISSIONS.every((p) => p.label.length > 0)).toBe(true);
  });

  it("لا يُمنح غير القابل للمنح", () => {
    expect(isGrantable("refund")).toBe(true);
    expect(isGrantable("prices")).toBe(false);
    expect(sanitizeGrants(["prices", "refund", "approve", "refund", "users", "x"])).toEqual(["approve", "refund"]);
  });
});

describe("hasPermission — مثل has_permission() في القاعدة", () => {
  it("القائد كل الصلاحيات بمستوى aal2", () => {
    for (const p of PERMISSIONS) expect(hasPermission(LEADER, p.key, AAL2)).toBe(true);
    expect(isLeader(LEADER, AAL2)).toBe(true);
  });

  it("القائد بلا aal2 لا شيء", () => {
    expect(hasPermission(LEADER, "prices", AAL1)).toBe(false);
    expect(hasPermission(LEADER, "approve", { aal: null })).toBe(false);
    expect(isLeader(LEADER, AAL1)).toBe(false);
  });

  it("المشرف الممنوح فقط، وغير القابل للمنح لا يصله ولو مُنح", () => {
    expect(hasPermission(SUPERVISOR, "approve", AAL1)).toBe(true);
    expect(hasPermission(SUPERVISOR, "refund", AAL1)).toBe(false);
    expect(hasPermission(SUPERVISOR, "prices", AAL1)).toBe(false);
    expect(hasPermission(SUPERVISOR, "settings", AAL1)).toBe(false);
    expect(permissionsOf(SUPERVISOR, AAL1)).toEqual(["approve", "confirm_payment"]);
  });

  it("المشرف المفروض عليه تطبيق التحقق يحتاج aal2", () => {
    const strict = { ...SUPERVISOR, mfa_required: true };
    expect(hasPermission(strict, "approve", AAL1)).toBe(false);
    expect(hasPermission(strict, "approve", AAL2)).toBe(true);
  });

  it("المندوب بلا صلاحيات لوحة", () => {
    expect(hasPermission(AGENT, "approve", AAL2)).toBe(false);
    expect(permissionsOf(AGENT, AAL2)).toEqual([]);
  });

  it("الحساب المعطّل لا شيء", () => {
    expect(hasPermission({ ...LEADER, active: false }, "approve", AAL2)).toBe(false);
    expect(isSessionValid(null)).toBe(false);
  });

  it("«أخرجه من كل الأجهزة»: الجلسة الأقدم من الإخراج مرفوضة", () => {
    const revoked = { ...SUPERVISOR, sessions_revoked_at: "2026-12-16T12:00:00Z" };
    expect(hasPermission(revoked, "approve", { aal: "aal1", issued_at: "2026-12-16T11:59:59Z" })).toBe(false);
    // مطابق لـ SQL (jwt_issued_at() > sessions_revoked_at): لحظة الإخراج نفسها مرفوضة، وما بعدها مقبول
    expect(hasPermission(revoked, "approve", { aal: "aal1", issued_at: "2026-12-16T12:00:00Z" })).toBe(false);
    expect(hasPermission(revoked, "approve", { aal: "aal1", issued_at: "2026-12-16T12:00:01Z" })).toBe(true);
    expect(hasPermission(revoked, "approve", { aal: "aal1" })).toBe(false);
  });

  it("بلا جلسة يُفحص الدور والتفعيل والمنح فقط (إظهار الأزرار)", () => {
    expect(hasPermission(SUPERVISOR, "approve")).toBe(true);
    expect(hasPermission(LEADER, "prices")).toBe(true);
    expect(hasPermission(SUPERVISOR, "unknown_key")).toBe(false);
  });
});
