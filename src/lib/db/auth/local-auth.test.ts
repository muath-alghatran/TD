/**
 * الدخول على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار)، بالمنطق نفسه الذي يعمل على
 * Supabase: أرقام الاختبار وصف العميل ورفع «كراجي»، ودخول الموظفين والقفل بعد 5 محاولات، وكلمة المرور
 * المؤقتة، وتطبيق التحقق (تسجيل وتحدٍّ وaal2)، والجلسة والصلاحيات بالمنفّذ المحلي (localExecutorFor)
 * مطابقة لـ has_permission في القاعدة، و«أخرجه من كل الأجهزة».
 * كوكي الجلسة المحلية لا يُكتب خارج طلب، فيُستبدل بمسجّل.
 */
import { TOTP } from "otpauth";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PERMISSIONS } from "@/lib/domain/permissions";
import { allowAll, dbRateLimiter } from "@/lib/rate-limit";
import type { GarageVehicleInput } from "@/lib/validation/auth";

const cookie = vi.hoisted(() => ({ written: [] as unknown[], cleared: 0 }));
vi.mock("../local/session-cookie", () => ({
  writeLocalSession: async (actor: unknown) => {
    cookie.written.push(actor);
    return actor;
  },
  clearLocalSession: async () => {
    cookie.cleared += 1;
  },
  readLocalActor: async () => ({ role: "anon" }),
}));

import { localExecutorFor } from "../exec";
import { DbError, eq, type Actor } from "../exec/types";
import { LOCAL_LEADER_TOTP_SECRET, localStaff } from "../local/fixtures";
import { localDb, resetLocalDb } from "../local/instance";
import { loadSessionRows } from "../session";
import type { AuthenticatedActor } from "./access";
import { sendCustomerCode, verifyCustomerCode, type PhoneAuthBackend } from "./customer-flow";
import { localPhoneBackend, localStaffBackend } from "./local-backend";
import { CUSTOMER_MESSAGES, STAFF_MESSAGES } from "./messages";
import { buildSession, can } from "./session-model";
import { clearStaffMfaFor, createStaffLoginFor, deleteStaffLoginFor, setStaffLoginPasswordFor } from "./staff-accounts";
import { changeStaffPassword, mfaMode, signInStaff, startTotpEnrollment, verifyTotp } from "./staff-flow";

const phones = localPhoneBackend();
const staffAuth = localStaffBackend();
// العدّاد بدور الخادم كما في الإجراءات (serverRateLimiter): الزائر لا ينفّذ check_rate_limit
const anonLimiter = () => dbRateLimiter(localExecutorFor({ role: "service_role" }));

function vehicle(id: string, extra: Partial<GarageVehicleInput> = {}): GarageVehicleInput {
  return { id, make: "تويوتا", model: "لاندكروزر", year: 2018, trim: "", vin: "", plate: "—", ...extra };
}

async function signIn(username: string, password: string) {
  return signInStaff(staffAuth, allowAll, { username, password, ip: null, userAgent: "vitest" });
}

/** آخر جلسة كتبها الدخول */
function lastSession(): AuthenticatedActor {
  return cookie.written[cookie.written.length - 1] as AuthenticatedActor;
}

async function sessionFor(actor: AuthenticatedActor) {
  const rows = await loadSessionRows(localExecutorFor(actor), actor.sub);
  return buildSession(actor, { aal: actor.aal ?? "aal1", iat: actor.iat ?? null, authTime: null }, rows);
}

beforeAll(async () => {
  await localDb();
}, 60_000);

afterAll(async () => {
  await resetLocalDb();
});

beforeEach(() => {
  cookie.written.length = 0;
  cookie.cleared = 0;
});

describe("دخول العميل بأرقام الاختبار", () => {
  it("رقم الاختبار يُرسل له، وغيره برسالة أرقام الاختبار", async () => {
    expect(await sendCustomerCode(phones, anonLimiter(), { phone: "0500000001" }, null)).toEqual({
      ok: true,
      phone: "0500000001",
      channel: "test",
      resendAfter: 45,
    });
    expect(await sendCustomerCode(phones, anonLimiter(), { phone: "0551234567" }, null)).toEqual({
      ok: false,
      error: CUSTOMER_MESSAGES.testNumbersOnly,
      field: "phone",
    });
  });

  it("الكود الخطأ لا يفتح جلسة، والصحيح يفتحها وينشئ صف العميل بالاسم ويرفع كراجي بنفس المعرّفات", async () => {
    const wrong = await verifyCustomerCode(phones, anonLimiter(), { name: "سعد", phone: "0500000001", code: "000000", garage: [] }, null);
    expect(wrong).toEqual({ ok: false, error: CUSTOMER_MESSAGES.code, wrong: true, field: "code" });
    expect(cookie.written).toHaveLength(0);

    const garage = [
      vehicle("1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed", { slug: "toyota-land-cruiser", generationId: "toyota-land-cruiser-j200", vin: "jtmhv05j604123456", plate: "ر ن ح 4729" }),
      vehicle("2c8e7cde-ccfe-4c3e-8c6e-bc9efccd5cfe", { make: "شيري", model: "تيقو", year: 0, slug: "not-a-real-slug", generationId: "nope", generationLabel: "2020-2024" }),
    ];
    const ok = await verifyCustomerCode(phones, anonLimiter(), { name: "سعد", phone: "0500000001", code: "123456", garage }, null);
    expect(ok).toMatchObject({ ok: true, customer: { name: "سعد", phone: "0500000001" }, garageUploaded: 2 });
    expect(lastSession()).toMatchObject({ role: "authenticated", aal: "aal1", phone: "966500000001" });

    const db = await localDb();
    const rows = await db.query<{ id: string; vehicle_slug: string | null; generation_id: string | null; year: number | null; label: string; vin: string | null; plate: unknown }>(
      "select id, vehicle_slug, generation_id, year, label, vin, plate from public.customer_vehicles where customer_id = $1 order by id",
      [lastSession().sub],
    );
    expect(rows).toEqual([
      {
        id: garage[0].id,
        vehicle_slug: "toyota-land-cruiser",
        generation_id: "toyota-land-cruiser-j200",
        year: 2018,
        label: "تويوتا لاندكروزر 2018",
        vin: "JTMHV05J604123456",
        plate: { text: "ر ن ح 4729" },
      },
      { id: garage[1].id, vehicle_slug: null, generation_id: null, year: null, label: "شيري تيقو 2020-2024", vin: null, plate: null },
    ]);

    // دخول ثانٍ بنفس الجهاز: لا تكرار، والاسم الجديد يُحفظ
    const again = await verifyCustomerCode(phones, anonLimiter(), { name: "سعد العتيبي", phone: "0500000001", code: "123456", garage }, null);
    expect(again).toMatchObject({ ok: true, customer: { name: "سعد العتيبي" }, garageUploaded: 0 });

    // عميل آخر على الجهاز نفسه: معرّفات الجهاز مسجّلة لغيره فتُترك بلا خطأ
    const other = await verifyCustomerCode(phones, anonLimiter(), { name: "فهد", phone: "0500000002", code: "123456", garage }, null);
    expect(other).toMatchObject({ ok: true, garageUploaded: 0 });
  });

  it("حد محاولات الكود: 10 كل 10 دقائق لكل جوال غير رقم اختبار", async () => {
    const strict: PhoneAuthBackend = { ...phones, isTestNumber: () => false, verifyOtp: async () => ({ ok: false, reason: "wrong" }) };
    const limiter = anonLimiter();
    const errors: string[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await verifyCustomerCode(strict, limiter, { name: "سعد", phone: "0559999999", code: "111111", garage: [] }, null);
      if (!res.ok) errors.push(res.error);
    }
    expect(errors.slice(0, 10).every((e) => e === CUSTOMER_MESSAGES.code)).toBe(true);
    expect(errors[10]).toBe(CUSTOMER_MESSAGES.verifyLimited);
  });
});

describe("دخول الموظفين", () => {
  it("المشرف يدخل بجلسة جاهزة ويُسجَّل جهازه", async () => {
    const res = await signIn("supervisor", localStaff("supervisor")!.password);
    expect(res).toMatchObject({ ok: true, gate: "ok", staff: { username: "supervisor", failed_attempts: 0 } });
    expect(lastSession()).toMatchObject({ aal: "aal1", email: "supervisor@staff.trustdrive.invalid" });
    const db = await localDb();
    const logins = await db.query<{ success: boolean; user_agent: string }>(
      "select success, user_agent from public.staff_logins where username = 'supervisor' order by id desc limit 1",
    );
    expect(logins[0]).toEqual({ success: true, user_agent: "vitest" });
  });

  it("القائد يحتاج تطبيق التحقق، والمشرف الجديد تغيير كلمة المرور", async () => {
    expect(await signIn("LEADER", localStaff("leader")!.password)).toMatchObject({ ok: true, gate: "mfa" });
    expect(await signIn("newsup", localStaff("newsup")!.password)).toMatchObject({ ok: true, gate: "password" });
  });

  it("اسم غير موجود وكلمة خاطئة نفس الرسالة", async () => {
    expect(await signIn("nobody", "whatever")).toEqual({ ok: false, code: "invalid", error: STAFF_MESSAGES.invalid });
  });

  it("القفل: 5 محاولات خاطئة تقفل الحساب 15 دقيقة، والصحيحة أثناءه تُرفض بلا تجربة كلمة المرور", async () => {
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await signIn("supervisor2", "wrong-password"));
    expect(results.slice(0, 4).every((r) => !r.ok && r.code === "invalid")).toBe(true);
    const fifth = results[4];
    expect(fifth.ok).toBe(false);
    if (!fifth.ok) {
      expect(fifth.code).toBe("locked");
      expect(fifth.error).toMatch(/^الحساب مقفول مؤقتاً بعد محاولات كثيرة\. جرّب بعد 15 دقيقة\.$/);
    }
    const spy = vi.spyOn(staffAuth, "signInWithPassword");
    const during = await signIn("supervisor2", localStaff("supervisor2")!.password);
    expect(during).toMatchObject({ ok: false, code: "locked" });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();

    // بعد انتهاء القفل يدخل
    const db = await localDb();
    await db.query("update public.staff set locked_until = now() - interval '1 second' where username = 'supervisor2'");
    expect(await signIn("supervisor2", localStaff("supervisor2")!.password)).toMatchObject({ ok: true, gate: "ok", staff: { failed_attempts: 0 } });
  });

  it("الحساب المعطّل لا يدخل ولو كلمة المرور صحيحة، والجلسة تُمسح", async () => {
    const db = await localDb();
    await db.query("update public.staff set active = false where username = 'newsup'");
    try {
      expect(await signIn("newsup", localStaff("newsup")!.password)).toEqual({ ok: false, code: "inactive", error: STAFF_MESSAGES.inactive });
      expect(cookie.cleared).toBe(1);
    } finally {
      await db.query("update public.staff set active = true where username = 'newsup'");
    }
  });
});

describe("كلمة المرور المؤقتة وتطبيق التحقق", () => {
  it("أول دخول: كلمة جديدة غير الاسم وغير الحالية، ثم تسقط المؤقتة", async () => {
    const first = await signIn("newsup", localStaff("newsup")!.password);
    expect(first).toMatchObject({ ok: true, gate: "password" });
    const actor = lastSession();
    expect(await changeStaffPassword(staffAuth, actor, "newsup", "newsup-2026-pass")).toEqual({ ok: false, error: STAFF_MESSAGES.sameAsUsername });
    expect(await changeStaffPassword(staffAuth, actor, "newsup", "garage-2026-x")).toEqual({ ok: true });
    expect((await sessionFor(actor)).staff?.gate).toBe("ok");
    // نفس الكلمة الحالية لا تُقبل كلمة جديدة
    expect(await changeStaffPassword(staffAuth, actor, "newsup", "garage-2026-x")).toEqual({ ok: false, error: "اختر كلمة مرور جديدة غير الحالية." });
    expect(await signIn("newsup", localStaff("newsup")!.password)).toMatchObject({ ok: false, code: "invalid" });
    expect(await signIn("newsup", "garage-2026-x")).toMatchObject({ ok: true, gate: "ok" });
  });

  it("تحدي القائد: الكود الخطأ يُرفض، والصحيح يرفع الجلسة إلى aal2، وكود الفترة التالية مقبول", async () => {
    await signIn("leader", localStaff("leader")!.password);
    const actor = lastSession();
    expect(await mfaMode(staffAuth, actor)).toMatchObject({ mode: "challenge" });
    expect(await verifyTotp(staffAuth, actor, { code: "000000" })).toEqual({ ok: false, error: STAFF_MESSAGES.totp });

    const code = TOTP.generate({ secret: LOCAL_LEADER_TOTP_SECRET });
    const ok = await verifyTotp(staffAuth, actor, { code });
    expect(ok).toMatchObject({ ok: true, actor: { aal: "aal2", sub: actor.sub } });
    expect(lastSession().aal).toBe("aal2");
    // نافذة فترة واحدة قبل وبعد، وما بعدها مرفوض
    expect(await verifyTotp(staffAuth, actor, { code: TOTP.generate({ secret: LOCAL_LEADER_TOTP_SECRET, timestamp: Date.now() + 30_000 }) })).toMatchObject({ ok: true });
    expect(await verifyTotp(staffAuth, actor, { code: TOTP.generate({ secret: LOCAL_LEADER_TOTP_SECRET, timestamp: Date.now() + 120_000 }) })).toEqual({
      ok: false,
      error: STAFF_MESSAGES.totp,
    });

    const session = await sessionFor(lastSession());
    expect(session).toMatchObject({ kind: "staff", aal: "aal2", staff: { gate: "ok", role: "leader" } });
  });

  it("التسجيل لأول مرة: رمز QR ومفتاح، وأول كود يؤكد العامل فيصير تحدياً", async () => {
    const db = await localDb();
    await db.query("update public.staff set mfa_required = true where username = 'supervisor'");
    try {
      await signIn("supervisor", localStaff("supervisor")!.password);
      const actor = lastSession();
      expect((await sessionFor(actor)).staff?.gate).toBe("mfa");
      expect(await mfaMode(staffAuth, actor)).toEqual({ mode: "enroll" });

      const enrolled = await startTotpEnrollment(staffAuth, actor, "supervisor");
      expect(enrolled.ok).toBe(true);
      if (!enrolled.ok) return;
      expect(enrolled.qr.startsWith("data:image/svg+xml")).toBe(true);
      expect(enrolled.uri).toMatch(/^otpauth:\/\/totp\/TrustDrive:supervisor\?/);
      expect(enrolled.secret).toMatch(/^[A-Z2-7]+$/);

      // عامل لغير صاحبه يُرفض
      expect(await verifyTotp(staffAuth, actor, { factorId: "00000000-0000-4000-8000-000000000000", code: "123456" })).toMatchObject({ ok: false });
      const code = TOTP.generate({ secret: enrolled.secret });
      expect(await verifyTotp(staffAuth, actor, { factorId: enrolled.factorId, code })).toMatchObject({ ok: true, actor: { aal: "aal2" } });
      expect(await mfaMode(staffAuth, actor)).toEqual({ mode: "challenge", factorId: enrolled.factorId });
      expect(await startTotpEnrollment(staffAuth, actor, "supervisor")).toMatchObject({ ok: false });
    } finally {
      await db.query("update public.staff set mfa_required = false where username = 'supervisor'");
    }
  });
});

describe("الجلسة والصلاحيات بالمنفّذ المحلي", () => {
  const now = () => Math.floor(Date.now() / 1000);
  const actorOf = (username: string, aal: "aal1" | "aal2", iat = now()): AuthenticatedActor => ({
    role: "authenticated",
    sub: localStaff(username)!.id,
    aal,
    iat,
    email: `${username}@staff.trustdrive.invalid`,
  });

  async function dbHas(actor: Actor, key: string): Promise<boolean> {
    return localExecutorFor(actor).rpc("has_permission", { p: key as never });
  }

  it("صلاحيات الجلسة تطابق has_permission في القاعدة لكل مفتاح (مشرف بلا استرداد، وقائد بالمستويين)", async () => {
    for (const actor of [actorOf("supervisor2", "aal1"), actorOf("leader", "aal1"), actorOf("leader", "aal2"), actorOf("supervisor", "aal1")]) {
      const session = await sessionFor(actor);
      for (const { key } of PERMISSIONS) expect(can(session, key), `${actor.sub} ${actor.aal} ${key}`).toBe(await dbHas(actor, key));
    }
    const sup2 = await sessionFor(actorOf("supervisor2", "aal1"));
    expect(sup2.staff?.permissions).toEqual(["approve", "confirm_payment", "cancel", "ship", "reports"]);
    expect(can(sup2, "refund")).toBe(false);
    expect((await sessionFor(actorOf("leader", "aal1"))).staff?.gate).toBe("mfa");
    expect(await localExecutorFor(actorOf("leader", "aal2")).rpc("is_leader", {})).toBe(true);
  });

  it("العميل بجلسته عميل، والموظف لا يقرأ صف عميل بلا صلاحية… والعكس", async () => {
    await verifyCustomerCode(phones, anonLimiter(), { name: "نورة", phone: "0500000003", code: "123456", garage: [] }, null);
    const customer = await sessionFor(lastSession());
    expect(customer).toMatchObject({ kind: "customer", customer: { phone: "0500000003", name: "نورة" } });
    expect(await localExecutorFor(lastSession()).rpc("is_staff", {})).toBe(false);
  });

  it("«أخرجه من كل الأجهزة»: الجلسة السابقة زائر بسببها، والجديدة تصل، والمشرف لا يملكها", async () => {
    const before = actorOf("supervisor", "aal1", now() - 120);
    expect((await sessionFor(before)).kind).toBe("staff");
    const denied = await localExecutorFor(actorOf("supervisor2", "aal1")).rpc("staff_revoke_sessions", { p_staff: localStaff("supervisor")!.id }).catch((e: unknown) => e);
    expect(denied).toBeInstanceOf(DbError);
    expect((denied as DbError).dbMessage).toBe("forbidden");

    await localExecutorFor(actorOf("leader", "aal2")).rpc("staff_revoke_sessions", { p_staff: localStaff("supervisor")!.id });
    expect(await sessionFor(before)).toMatchObject({ kind: "anon", ended: "revoked" });
    expect(await localExecutorFor(before).rpc("is_staff", {})).toBe(false);
    const after = actorOf("supervisor", "aal1", now() + 2);
    expect((await sessionFor(after)).kind).toBe("staff");

    const row = await localExecutorFor(actorOf("leader", "aal2")).selectOne("staff", { filters: [eq("username", "supervisor")] });
    expect(row?.sessions_revoked_at).not.toBeNull();
  });
});

describe("حسابات الدخول من شاشة المستخدمين (القائد)", () => {
  it("حساب جديد بكلمة مؤقتة وصف staff بجلسة القائد، ثم أول دخول يطلب تغيير كلمة المرور، وإعادة التعيين وحذف تطبيق التحقق", async () => {
    const leader = localExecutorFor({ role: "authenticated", sub: localStaff("leader")!.id, aal: "aal2", iat: Math.floor(Date.now() / 1000) });
    const { userId } = await createStaffLoginFor("counter1", "temp-pass-2026");
    await expect(createStaffLoginFor("counter1", "x")).rejects.toMatchObject({ dbMessage: "duplicate_username" });
    await leader.insert("staff", { id: userId, username: "counter1", display_name: "مشرف الكاونتر", role: "supervisor", mfa_required: true });
    await leader.insert("staff_permissions", [{ staff_id: userId, permission_key: "approve" }]);

    const first = await signIn("counter1", "temp-pass-2026");
    expect(first).toMatchObject({ ok: true, gate: "mfa", staff: { must_change_password: true } });

    // تسجيل تطبيق التحقق ثم حذفه من القائد: يرجع للتسجيل
    const actor = lastSession();
    const enrolled = await startTotpEnrollment(staffAuth, actor, "counter1");
    if (!enrolled.ok) throw new Error(enrolled.error);
    await verifyTotp(staffAuth, actor, { factorId: enrolled.factorId, code: TOTP.generate({ secret: enrolled.secret }) });
    expect(await mfaMode(staffAuth, actor)).toMatchObject({ mode: "challenge" });
    await clearStaffMfaFor(userId);
    expect(await mfaMode(staffAuth, actor)).toEqual({ mode: "enroll" });

    await setStaffLoginPasswordFor(userId, "reset-pass-2027");
    expect(await signIn("counter1", "temp-pass-2026")).toMatchObject({ ok: false, code: "invalid" });
    expect(await signIn("counter1", "reset-pass-2027")).toMatchObject({ ok: true });

    await leader.delete("staff", [eq("id", userId)]);
    await deleteStaffLoginFor(userId);
    expect(await signIn("counter1", "reset-pass-2027")).toMatchObject({ ok: false, code: "invalid" });
  });
});
