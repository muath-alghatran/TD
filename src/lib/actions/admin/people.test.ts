/**
 * العملاء والمستخدمون من الخادم (برومت v3.0 §5.7 و§5.9، ومعيارا القبول «المستخدمون» و«الصلاحيات»): Server
 * Actions على القاعدة المحلية (PGlite بالترحيلات نفسها) بجلسة القائد بتطبيق التحقق، وبجلسات تُرفض (مشرف،
 * قائد بلا تطبيق التحقق، عميل، زائر) قبل القاعدة. الجوال يصل مخفياً لمن بلا view_full_phone، وكلمة المرور
 * المؤقتة لا تدخل أي سجل. كوكي الجلسة المحلية لا يُقرأ خارج طلب، فيُستبدل بمنفّذ يختاره الاختبار.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/lib/db/exec/types";

const session = vi.hoisted(() => ({ actor: { role: "anon" } as unknown }));

vi.mock("@/lib/db/local/session-cookie", () => ({
  readLocalActor: async () => session.actor,
  writeLocalSession: async (actor: unknown) => actor,
  clearLocalSession: async () => {},
}));

import { loadCustomerFile, searchCustomers } from "@/lib/db/admin/customers";
import { loadActivity, loadStaffMember, loadStaffMembers, loadStaffSessions } from "@/lib/db/admin/users";
import { DB_ERROR_TEXT } from "@/lib/db/errors";
import { localExecutorFor } from "@/lib/db/exec";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { addCustomerNote, setCustomerBlockedAction } from "./customers";
import {
  clearStaffMfaAction,
  createStaffAction,
  resetStaffPasswordAction,
  saveStaffPermissionsAction,
  setStaffActiveAction,
  setStaffMfaRequiredAction,
} from "./users";

const LEADER = localLeaderActor();
const LEADER_AAL1: Actor = { ...(LEADER as Extract<Actor, { role: "authenticated" }>), aal: "aal1" };
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };
const SUPERVISOR2: Actor = { role: "authenticated", sub: LOCAL_STAFF[2].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[2].username) };
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[8])!, phone: authPhone(LOCAL_TEST_PHONES[8]) };
const ANON: Actor = { role: "anon" };

function as(actor: Actor): void {
  session.actor = actor;
}

let customerId = "";
let customerPhone = "";

beforeAll(async () => {
  await localDb();
  const row = await localExecutorFor(CUSTOMER).rpc("ensure_customer", { p_name: "عميل اختبار الأشخاص" });
  customerId = row.id;
  customerPhone = row.phone;
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

beforeEach(() => {
  as(ANON);
});

describe("المستخدمون: غير القائد يُرفض من الخادم قبل القاعدة", () => {
  const cases: [string, Actor, string][] = [
    ["مشرف بكل الصلاحيات القابلة للمنح", SUPERVISOR, "leader_only"],
    ["القائد بكلمة المرور وحدها (بلا تطبيق التحقق)", LEADER_AAL1, "forbidden"],
    ["عميل", CUSTOMER, "not_authenticated"],
    ["زائر", ANON, "not_authenticated"],
  ];
  for (const [name, actor, code] of cases) {
    it(`${name}: كل Actions المستخدمين ترجع الرفض ولا يتغير شيء`, async () => {
      const db = await localDb();
      const staffBefore = (await db.query<{ n: number }>("select count(*)::int as n from public.staff"))[0].n;
      const target = LOCAL_STAFF[3].id;
      as(actor);
      const results = await Promise.all([
        createStaffAction({ username: "blocked.user", display_name: "ممنوع", role: "supervisor", permissions: ["approve"] }),
        saveStaffPermissionsAction({ staff_id: target, permissions: ["refund"] }),
        setStaffActiveAction({ staff_id: target, active: false }),
        setStaffMfaRequiredAction({ staff_id: target, required: true }),
        resetStaffPasswordAction({ staff_id: target }),
        clearStaffMfaAction({ staff_id: target }),
      ]);
      for (const r of results) {
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.code).toBe(code);
          expect(r.error).toBe(DB_ERROR_TEXT[code as keyof typeof DB_ERROR_TEXT]);
        }
      }
      expect((await db.query<{ n: number }>("select count(*)::int as n from public.staff"))[0].n).toBe(staffBefore);
      expect(await db.query("select 1 from auth.users where email = $1", [staffEmail("blocked.user")])).toHaveLength(0);
      expect((await db.query<{ active: boolean }>("select active from public.staff where id = $1", [target]))[0].active).toBe(true);
    });
  }

  it("النداء المباشر لدوال القاعدة وجدولها بجلسة المشرف يُرفض أيضاً", async () => {
    const db = localExecutorFor(SUPERVISOR);
    await expect(db.rpc("admin_staff_set_active", { p_staff: LOCAL_STAFF[3].id, p_active: false })).rejects.toMatchObject({ dbMessage: "forbidden" });
    await expect(db.rpc("admin_staff_performance", { p_from: null, p_to: null })).rejects.toMatchObject({ dbMessage: "forbidden" });
    expect(await db.select("activity_log", { limit: 1 })).toEqual([]);
  });
});

describe("القائد ينشئ مشرفاً ويديره", () => {
  let newId = "";
  let tempPassword = "";

  it("إنشاء مشرف: كلمة مؤقتة قوية تظهر في الرد وحده، ويُطلب تغييرها، والصلاحيات القابلة للمنح فقط", async () => {
    as(LEADER);
    const res = await createStaffAction({ username: "Ali.Test", display_name: "علي", role: "supervisor", mfa_required: true, permissions: ["reports", "approve"] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    newId = res.id;
    tempPassword = res.password;
    expect(res.username).toBe("ali.test");
    expect(res.password).toHaveLength(14);
    expect(/[a-z]/.test(res.password) && /[A-Z]/.test(res.password) && /\d/.test(res.password)).toBe(true);

    const db = await localDb();
    const staff = (await db.query<{ must_change_password: boolean; mfa_required: boolean; role: string }>("select * from public.staff where id = $1", [newId]))[0];
    expect(staff).toMatchObject({ must_change_password: true, mfa_required: true, role: "supervisor" });
    const granted = await db.query<{ permission_key: string }>("select permission_key from public.staff_permissions where staff_id = $1 order by 1", [newId]);
    expect(granted.map((g) => g.permission_key)).toEqual(["approve", "reports"]);
    // كلمة المرور مخزّنة مجزّأة فقط، ولا أثر لها في سجل النشاط
    const hash = (await db.query<{ password_hash: string }>("select password_hash from auth.passwords where user_id = $1", [newId]))[0].password_hash;
    expect(hash).not.toContain(tempPassword);
    const logs = await db.query<{ blob: string }>("select (coalesce(before::text, '') || coalesce(after::text, '')) as blob from public.activity_log where entity in ('staff', 'staff_permissions')");
    expect(logs.some((l) => l.blob.includes(tempPassword))).toBe(false);
  });

  it("اسم مستخدم مكرر يُرفض بنص عربي ولا يبقى حساب دخول يتيم", async () => {
    as(LEADER);
    const db = await localDb();
    const before = (await db.query<{ n: number }>("select count(*)::int as n from auth.users"))[0].n;
    const dup = await createStaffAction({ username: "ali.test", display_name: "ثاني", role: "agent" });
    expect(dup).toMatchObject({ ok: false, code: "duplicate_username" });
    const bad = await createStaffAction({ username: "x", display_name: "ثاني", role: "agent" });
    expect(bad).toMatchObject({ ok: false, code: "invalid_entry", field: "username" });
    expect((await db.query<{ n: number }>("select count(*)::int as n from auth.users"))[0].n).toBe(before);
  });

  it("المصفوفة تُحفظ بالقابل للمنح فقط، وسجل النشاط يعرض الأفعال بفاعلها", async () => {
    as(LEADER);
    const saved = await saveStaffPermissionsAction({ staff_id: newId, permissions: ["cancel", "ship"] });
    expect(saved).toMatchObject({ ok: true, permissions: ["cancel", "ship"] });
    expect(await saveStaffPermissionsAction({ staff_id: newId, permissions: ["prices"] })).toMatchObject({ ok: false, code: "invalid_entry" });
    const leaderDb = localExecutorFor(LEADER);
    const member = await loadStaffMember(leaderDb, newId);
    expect(member?.permissions).toEqual(["cancel", "ship"]);
    const page = await loadActivity(leaderDb, { actor: LOCAL_STAFF[0].id, entity: "staff_permissions", action: null, from: null, to: null, page: 1 });
    expect(page.rows.length).toBeGreaterThan(0);
    expect(page.rows.every((r) => r.actor_name === LOCAL_STAFF[0].display_name && r.entity === "staff_permissions")).toBe(true);
  });

  it("فرض تطبيق التحقق، وإعادة التعيين تطلب تغيير كلمة المرور وتُخرجه، والتعطيل ثم التفعيل", async () => {
    as(LEADER);
    expect(await setStaffMfaRequiredAction({ staff_id: newId, required: false })).toMatchObject({ ok: true, mfa_required: false });
    expect(await setStaffMfaRequiredAction({ staff_id: newId, required: true })).toMatchObject({ ok: true, mfa_required: true });
    expect(await setStaffMfaRequiredAction({ staff_id: LOCAL_STAFF[0].id, required: false })).toMatchObject({ ok: false, code: "leader_mfa_required" });

    const db = await localDb();
    await db.query("update public.staff set must_change_password = false where id = $1", [newId]);
    const oldHash = (await db.query<{ password_hash: string }>("select password_hash from auth.passwords where user_id = $1", [newId]))[0].password_hash;
    const reset = await resetStaffPasswordAction({ staff_id: newId });
    expect(reset.ok).toBe(true);
    if (reset.ok) expect(reset.password).not.toBe(tempPassword);
    const row = (await db.query<{ must_change_password: boolean; sessions_revoked_at: string | null }>("select must_change_password, sessions_revoked_at from public.staff where id = $1", [newId]))[0];
    expect(row.must_change_password).toBe(true);
    expect(row.sessions_revoked_at).not.toBeNull();
    expect((await db.query<{ password_hash: string }>("select password_hash from auth.passwords where user_id = $1", [newId]))[0].password_hash).not.toBe(oldHash);

    expect(await setStaffActiveAction({ staff_id: newId, active: false })).toMatchObject({ ok: true, active: false });
    expect(await setStaffActiveAction({ staff_id: LOCAL_STAFF[0].id, active: false })).toMatchObject({ ok: false, code: "cannot_disable_self" });
    expect(await setStaffActiveAction({ staff_id: newId, active: true })).toMatchObject({ ok: true, active: true });
    expect(await clearStaffMfaAction({ staff_id: newId })).toEqual({ ok: true });
  });

  it("القائمة ترتّب القائد أولاً، وجلسات الموظف ومرات دخوله تُقرأ", async () => {
    const leaderDb = localExecutorFor(LEADER);
    const staff = await loadStaffMembers(leaderDb);
    expect(staff[0].role).toBe("leader");
    expect(staff.map((s) => s.username)).toContain("ali.test");
    const sessions = await loadStaffSessions(leaderDb, newId);
    expect(Array.isArray(sessions.logins)).toBe(true);
  });
});

describe("العملاء", () => {
  it("الجوال مخفي لمن بلا view_full_phone وكامل لمن عنده، من القاعدة نفسها", async () => {
    const full = await searchCustomers(localExecutorFor(SUPERVISOR), { q: "اختبار الأشخاص", filter: "all", page: 1 });
    expect(full.phone_full).toBe(true);
    expect(full.rows.find((r) => r.id === customerId)?.phone).toBe(customerPhone);
    const masked = await searchCustomers(localExecutorFor(SUPERVISOR2), { q: "اختبار الأشخاص", filter: "all", page: 1 });
    expect(masked.phone_full).toBe(false);
    const phone = masked.rows.find((r) => r.id === customerId)?.phone ?? "";
    expect(phone).toContain("•");
    expect(phone.endsWith(customerPhone.slice(-3))).toBe(true);
    expect(phone).not.toContain(customerPhone.slice(0, 6));
    const file = await loadCustomerFile(localExecutorFor(SUPERVISOR2), customerId);
    expect(file?.customer.phone).toBe(phone);
    expect(await loadCustomerFile(localExecutorFor(SUPERVISOR2), "00000000-0000-4000-8000-0000000000ff")).toBeNull();
  });

  it("الملاحظة تُحفظ باسم كاتبها، والحظر يُسجَّل ويُفكّ، والعميل والزائر يُرفضان", async () => {
    as(SUPERVISOR);
    const note = await addCustomerNote({ customer_id: customerId, body: "يفضّل الاتصال مساءً" });
    expect(note.ok).toBe(true);
    if (note.ok) expect(note.note.author_name).toBe(LOCAL_STAFF[1].display_name);
    expect(await addCustomerNote({ customer_id: customerId, body: "ا" })).toMatchObject({ ok: false, code: "invalid_entry" });

    expect(await setCustomerBlockedAction({ customer_id: customerId, blocked: true, reason: "" })).toMatchObject({ ok: false, code: "invalid_entry" });
    expect(await setCustomerBlockedAction({ customer_id: customerId, blocked: true, reason: "طلبات وهمية" })).toMatchObject({ ok: true, blocked: true, blocked_reason: "طلبات وهمية" });
    const file = await loadCustomerFile(localExecutorFor(SUPERVISOR), customerId);
    expect(file?.customer).toMatchObject({ blocked: true, blocked_reason: "طلبات وهمية" });
    expect(file?.notes[0].body).toBe("يفضّل الاتصال مساءً");
    expect(await setCustomerBlockedAction({ customer_id: customerId, blocked: false })).toMatchObject({ ok: true, blocked: false, blocked_reason: null });
    const logs = await loadActivity(localExecutorFor(LEADER), { actor: null, entity: "customers", action: "customer.", from: null, to: null, page: 1 });
    expect(logs.rows.filter((r) => r.action === "customer.block")).toHaveLength(2);

    for (const actor of [CUSTOMER, ANON]) {
      as(actor);
      expect(await addCustomerNote({ customer_id: customerId, body: "ملاحظة" })).toMatchObject({ ok: false, code: "not_authenticated" });
      expect(await setCustomerBlockedAction({ customer_id: customerId, blocked: true, reason: "سبب كافٍ" })).toMatchObject({ ok: false, code: "not_authenticated" });
    }
  });
});
