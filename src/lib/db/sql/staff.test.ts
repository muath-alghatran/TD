/**
 * المستخدمون والصلاحيات والمحتوى (البرومت §5.6 و§5.9 ومعايير القبول §8): القائد ينشئ مشرفاً ويمنحه
 * صلاحيات قابلة للمنح فقط، وسجل النشاط يعرض الأفعال، و«أخرجه من كل الأجهزة»، والقفل بعد محاولات فاشلة،
 * وتعديل المحتوى بصلاحيته مع نسخه، واعتماد السياسات للقائد، والدوام من الإعدادات يحدّث جدول المركز.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createTestDb, type Actor, type TestDb } from "./harness";
import { createTeam, errorOf, type Team } from "./fixtures";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe("المستخدمون", () => {
  it("القائد ينشئ مشرفاً ويفرض عليه تطبيق التحقق، وأول دخول يطلب تغيير كلمة المرور، والسجل يعرض أفعاله", async () => {
    const id = await createAuthUser(t, { email: "newsup@staff.trustdrive.invalid" });
    await t.run(team.leader.actor, "insert into public.staff (id, username, display_name, role) values ($1, 'newsup', 'مشرف جديد', 'supervisor')", [id]);
    await t.run(team.leader.actor, "insert into public.staff_permissions (staff_id, permission_key) values ($1, 'approve'), ($1, 'ship')", [id]);
    await t.run(team.leader.actor, "update public.staff set mfa_required = true where id = $1", [id]);
    const row = await t.query<{ must_change_password: boolean; mfa_required: boolean }>("select must_change_password, mfa_required from public.staff where id = $1", [id]);
    expect(row[0]).toEqual({ must_change_password: true, mfa_required: true });

    // بتطبيق التحقق مفروضاً: جلسة aal1 لا تصل لشيء، وaal2 تصل
    const aal1: Actor = { role: "authenticated", sub: id, aal: "aal1" };
    const aal2: Actor = { role: "authenticated", sub: id, aal: "aal2" };
    // كلمة المرور المؤقتة لا تفتح شيئاً حتى مع تطبيق التحقق، وعلامتها لا يرفعها الموظف بجلسته: الخادم وحده
    expect((await t.run<{ ok: boolean }>(aal2, "select public.has_permission('approve') as ok"))[0].ok).toBe(false);
    expect((await errorOf(t.run(aal2, "select public.staff_mark_password_changed()"))).message).toMatch(/permission denied/);
    expect((await errorOf(t.run(aal2, "select public.staff_password_changed($1)", [id]))).message).toMatch(/permission denied/);
    await t.run({ role: "service_role" }, "select public.staff_password_changed($1)", [id]);
    expect((await t.query<{ must_change_password: boolean }>("select must_change_password from public.staff where id = $1", [id]))[0].must_change_password).toBe(false);
    expect((await t.run<{ ok: boolean }>(aal1, "select public.has_permission('approve') as ok"))[0].ok).toBe(false);
    expect((await t.run<{ ok: boolean }>(aal2, "select public.has_permission('approve') as ok"))[0].ok).toBe(true);

    const log = await t.run<{ action: string; actor_id: string }>(
      team.leader.actor,
      "select action, actor_id from public.activity_log where entity in ('staff', 'staff_permissions') and (entity_id = $1 or entity_id like $1 || ':%') order by id",
      [id],
    );
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(["staff.insert", "staff_permissions.insert", "staff.update"]));
    expect(log.every((l) => l.actor_id === team.leader.id || l.action === "staff.update")).toBe(true);
    // المشرف لا يقرأ السجل ولا ينشئ مستخدمين
    expect(await t.run(team.supervisor.actor, "select * from public.activity_log")).toHaveLength(0);
    const err = await errorOf(t.run(team.supervisor.actor, "insert into public.staff (id, username, display_name, role) values ($1, 'x1', 'x', 'supervisor')", [id]));
    expect(err.message).toMatch(/row-level security|duplicate key/);
  });

  it("«أخرجه من كل الأجهزة»: الجلسة الصادرة قبلها لا تصل لشيء، والجديدة تصل", async () => {
    const before = Math.floor(Date.now() / 1000) - 60;
    const old: Actor = { role: "authenticated", sub: team.viewer.id, aal: "aal1", iat: before };
    await t.query("insert into auth.sessions (user_id, aal) values ($1, 'aal1')", [team.viewer.id]);
    expect((await t.run<{ ok: boolean }>(old, "select public.is_staff() as ok"))[0].ok).toBe(true);
    await t.run(team.leader.actor, "select public.staff_revoke_sessions($1)", [team.viewer.id]);
    expect((await t.run<{ ok: boolean }>(old, "select public.is_staff() as ok"))[0].ok).toBe(false);
    expect(await t.query("select id from auth.sessions where user_id = $1", [team.viewer.id])).toHaveLength(0);
    // الرمز المجدَّد لجلسة قديمة: iat جديد لكن طابع amr قبل الإخراج، فيبقى مرفوضاً
    const refreshed: Actor = { role: "authenticated", sub: team.viewer.id, aal: "aal1", iat: Math.floor(Date.now() / 1000) + 2, auth_time: before };
    expect((await t.run<{ ok: boolean }>(refreshed, "select public.is_staff() as ok"))[0].ok).toBe(false);
    const fresh: Actor = { role: "authenticated", sub: team.viewer.id, aal: "aal1", iat: Math.floor(Date.now() / 1000) + 2 };
    expect((await t.run<{ ok: boolean }>(fresh, "select public.is_staff() as ok"))[0].ok).toBe(true);
    const sessions = await t.run<{ s: { logins: unknown[]; sessions: unknown[] } }>(team.leader.actor, "select public.staff_sessions($1) as s", [team.viewer.id]);
    expect(Array.isArray(sessions[0].s.logins)).toBe(true);
    const denied = await errorOf(t.run(team.supervisor.actor, "select public.staff_revoke_sessions($1)", [team.viewer.id]));
    expect(denied.message).toBe("forbidden");
  });

  it("قفل مؤقت بعد 5 محاولات فاشلة، والدخول الناجح يُرفض أثناءه", async () => {
    const username = (await t.query<{ username: string }>("select username from public.staff where id = $1", [team.supervisor.id]))[0].username;
    // الزائر والموظف لا ينفّذان دالتَي القفل: كان أي زائر يقفل حساباً باسمه
    for (const actor of [{ role: "anon" } as const, team.viewer.actor]) {
      expect((await errorOf(t.run(actor, "select public.staff_login_failed($1, 'x', '127.0.0.1')", [username]))).message).toMatch(/permission denied/);
      expect((await errorOf(t.run(actor, "select public.staff_login_status($1)", [username]))).message).toMatch(/permission denied/);
    }
    for (let i = 0; i < 5; i++) {
      await t.run({ role: "service_role" }, "select public.staff_login_failed($1, 'test-agent', '127.0.0.1')", [username]);
    }
    const status = await t.run<{ s: { locked_until: string | null } }>({ role: "service_role" }, "select public.staff_login_status($1) as s", [username]);
    expect(status[0].s.locked_until).not.toBeNull();
    const err = await errorOf(t.run(team.supervisor.actor, "select public.staff_login_succeeded('agent', '127.0.0.1')"));
    expect(err.message).toBe("account_locked");
    // اسم غير موجود لا يكشف شيئاً
    const none = await t.run<{ s: { locked_until: string | null } }>({ role: "service_role" }, "select public.staff_login_failed('nobody-here') as s");
    expect(none[0].s.locked_until).toBeNull();
    await t.query("update public.staff set locked_until = null, failed_attempts = 0 where id = $1", [team.supervisor.id]);
    const ok = await t.run<{ failed_attempts: number }>(team.supervisor.actor, "select failed_attempts from public.staff_login_succeeded('agent', '127.0.0.1')");
    expect(ok[0].failed_attempts).toBe(0);
  });

  it("القائد الأخير لا يُعطَّل", async () => {
    const leaders = await t.query<{ n: number }>("select count(*)::int as n from public.staff where role = 'leader' and active");
    expect(leaders[0].n).toBe(1);
    const err = await errorOf(t.run(team.leader.actor, "update public.staff set active = false where id = $1", [team.leader.id]));
    expect(err.message).toBe("last_leader");
  });
});

describe("المحتوى والإعدادات", () => {
  it("تعديل سؤال شائع بصلاحية المحتوى، ونسخته السابقة محفوظة، وبلا صلاحية يُرفض", async () => {
    const updated = await t.run(team.supervisor.actor, "update public.faq set a = 'إجابة جديدة' where id = 'scope' returning id");
    expect(updated).toHaveLength(1);
    const version = await t.query<{ before: { a: string }; after: { a: string }; actor: string }>(
      "select before, after, actor from public.content_versions where table_name = 'faq' and row_key = 'scope' order by id desc limit 1",
    );
    expect(version[0].after.a).toBe("إجابة جديدة");
    expect(version[0].before.a).not.toBe("إجابة جديدة");
    expect(version[0].actor).toBe(team.supervisor.id);
    const none = await t.run(team.viewer.actor, "update public.faq set a = 'x' where id = 'scope' returning id");
    expect(none).toHaveLength(0);
    const anon = await t.run<{ a: string }>({ role: "anon" }, "select a from public.faq where id = 'scope'");
    expect(anon[0].a).toBe("إجابة جديدة");
  });

  it("القائد يعدّل الدوام في الإعدادات فيتحدث جدول المركز، والمشرف لا", async () => {
    const hours = { closed_weekdays: [5], periods: [{ key: "morning", name: "الفترة الصباحية", from: "08:30", to: "12:00" }, { key: "evening", name: "الفترة المسائية", from: "16:00", to: "20:00" }] };
    await t.run(team.leader.actor, "update public.settings set value = $1::jsonb where key = 'hours'", [JSON.stringify(hours)]);
    const site = await t.run<{ opening_periods: { from: string }[] }>({ role: "anon" }, "select opening_periods from public.site");
    expect(site[0].opening_periods[0].from).toBe("08:30");
    const sup = await t.run(team.supervisor.actor, "update public.settings set value = '[]' where key = 'holidays' returning key");
    expect(sup).toHaveLength(0);
    // الإعداد الخاص لا يقرؤه الزائر
    const priv = await t.run({ role: "anon" }, "select key from public.settings where key = 'margin_alert_percent'");
    expect(priv).toHaveLength(0);
    const pub = await t.run<{ value: boolean }>({ role: "anon" }, "select value from public.settings where key = 'city_delivery_enabled'");
    expect(pub[0].value).toBe(true);
  });

  it("أعمدة الشحن في أنواع القطع للقائد وحده، والنشر لصلاحية الكتالوج", async () => {
    const box = await errorOf(t.run(team.supervisor.actor, "update public.part_types set default_box = '{\"l\":1,\"w\":1,\"h\":1,\"weight_kg\":1}' where key = 'coil'"));
    expect(box.message).toBe("leader_only");
    const pub = await t.run(team.supervisor.actor, "update public.part_types set synonyms = synonyms || array['كويل تجربة'] where key = 'coil' returning key");
    expect(pub).toHaveLength(1);
    await t.run(team.leader.actor, "update public.part_types set default_box = '{\"l\":20,\"w\":15,\"h\":10,\"weight_kg\":1.5}' where key = 'coil'");
    // أعمدة السعر القديمة في الأطقم والتصفية تبقى فارغة: السعر في prices وحده
    const keyPrice = await errorOf(t.run(team.leader.actor, "update public.key_sets set price = 100 where id = (select id from public.key_sets limit 1)"));
    expect(keyPrice.message).toMatch(/check constraint/);
  });

  it("اعتماد السياسة للقائد، وتعديل نصها يرجعها «مسودة» بنسخة جديدة", async () => {
    await t.run(team.supervisor.actor, "update public.policies set body = 'نص الشحن' where slug = 'shipping'");
    const deny = await errorOf(t.run(team.supervisor.actor, "update public.policies set status = 'approved' where slug = 'shipping'"));
    expect(deny.message).toBe("leader_only");
    const approved = await t.run<{ status: string; approved_by: string; version: number }>(
      team.leader.actor,
      "update public.policies set status = 'approved' where slug = 'shipping' returning status, approved_by, version",
    );
    expect(approved[0]).toMatchObject({ status: "approved", approved_by: team.leader.id, version: 2 });
    const edited = await t.run<{ status: string; version: number }>(
      team.supervisor.actor,
      "update public.policies set body = 'نص معدّل' where slug = 'shipping' returning status, version",
    );
    expect(edited[0]).toEqual({ status: "draft", version: 3 });
  });
});
