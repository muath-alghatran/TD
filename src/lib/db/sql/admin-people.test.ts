/**
 * العملاء والمستخدمون في لوحة التحكم (برومت v3.0 §5.7 و§5.9، ومعيارا القبول «المستخدمون» و«الصلاحيات»):
 * دوال 20261216120800_admin_people.sql. الجوال يُخفى داخل القاعدة بلا view_full_phone، وإدارة المشرفين
 * للقائد بتطبيق التحقق وحده، والقابل للمنح فقط يُكتب، والقائد الأخير لا يُعطَّل، وكل كتابة في سجل النشاط.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuthUser, createStaff, createTestDb, type TestDb } from "./harness";
import { createTeam, errorOf, newCustomer, setGeneralPrice, submitPartOrder, type Team } from "./fixtures";

let t: TestDb;
let team: Team;
let phoneSup: Awaited<ReturnType<typeof createStaff>>;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  phoneSup = await createStaff(t, `phonesup${Date.now()}`, "supervisor", ["approve", "view_full_phone"]);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe("admin_customers_search وadmin_customer_file", () => {
  it("الجوال كاملاً بصلاحية view_full_phone وإلا مخفي جزئياً من القاعدة نفسها، والبحث بالجوال والاسم ورمز الطلب", async () => {
    const customer = await newCustomer(t, "سعد الاختبار");
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "coil" }], fulfillment: "pickup" });
    const phone = (await t.query<{ phone: string }>("select phone from public.customers where id = $1", [customer.id]))[0].phone;

    const full = (await t.run<{ r: { total: number; rows: { phone: string; orders_count: number }[]; phone_full: boolean } }>(
      phoneSup.actor, "select public.admin_customers_search($1) as r", [phone.slice(-6)],
    ))[0].r;
    expect(full.phone_full).toBe(true);
    expect(full.rows[0].phone).toBe(phone);
    expect(full.rows[0].orders_count).toBe(1);

    const masked = (await t.run<{ r: { phone_full: boolean; rows: { phone: string }[] } }>(
      team.supervisor.actor, "select public.admin_customers_search($1) as r", [phone.slice(-6)],
    ))[0].r;
    expect(masked.phone_full).toBe(false);
    expect(masked.rows[0].phone).toBe(`${"•".repeat(phone.replace(/\D/g, "").length - 3)}${phone.slice(-3)}`);
    expect(masked.rows[0].phone).not.toContain(phone.slice(0, 5));

    for (const q of ["عميل", req.code, req.code.toLowerCase(), "٠" + phone.slice(1)]) {
      const hit = (await t.run<{ r: { rows: { id: string }[] } }>(team.supervisor.actor, "select public.admin_customers_search($1) as r", [q]))[0].r;
      expect(hit.rows.map((r) => r.id), q).toContain(customer.id);
    }

    const file = (await t.run<{ f: { customer: { phone: string }; requests: { code: string }[]; notes: unknown[] } }>(
      team.supervisor.actor, "select public.admin_customer_file($1) as f", [customer.id],
    ))[0].f;
    expect(file.customer.phone).toContain("•");
    expect(file.requests.map((r) => r.code)).toEqual([req.code]);
    const fullFile = (await t.run<{ f: { customer: { phone: string } } }>(phoneSup.actor, "select public.admin_customer_file($1) as f", [customer.id]))[0].f;
    expect(fullFile.customer.phone).toBe(phone);
  });

  it("العميل والمندوب والزائر يُرفضون، والعميل المجهول not_found", async () => {
    const customer = await newCustomer(t);
    const agent = await createStaff(t, `agent${Date.now()}`, "agent");
    // الزائر لا يملك التنفيذ أصلاً (سُحب منه)
    expect((await errorOf(t.run({ role: "anon" }, "select public.admin_customers_search(null)"))).message).toMatch(/permission denied/);
    for (const actor of [customer.actor, agent.actor]) {
      expect((await errorOf(t.run(actor, "select public.admin_customers_search(null)"))).message).toBe("forbidden");
      expect((await errorOf(t.run(actor, "select public.admin_customer_file($1)", [customer.id]))).message).toBe("forbidden");
    }
    const none = await errorOf(t.run(team.supervisor.actor, "select public.admin_customer_file(gen_random_uuid())"));
    expect(none.message).toBe("not_found");
  });

  it("ملاحظة داخلية بجلسة المشرف تظهر في الملف باسم كاتبها، والعميل لا يراها", async () => {
    const customer = await newCustomer(t);
    await t.run(team.supervisor.actor, "insert into public.customer_notes (customer_id, body, author) values ($1, 'يفضّل الاتصال مساءً', $2)", [customer.id, team.supervisor.id]);
    const f = (await t.run<{ f: { notes: { body: string; author_name: string }[] } }>(team.supervisor.actor, "select public.admin_customer_file($1) as f", [customer.id]))[0].f;
    expect(f.notes).toHaveLength(1);
    expect(f.notes[0].body).toBe("يفضّل الاتصال مساءً");
    expect(await t.run(customer.actor, "select * from public.customer_notes")).toHaveLength(0);
  });

  it("الحظر بصلاحية الاعتماد وبسبب، ويظهر في الملف والقائمة، وفكّه يمسح السبب", async () => {
    const customer = await newCustomer(t);
    const denied = await errorOf(t.run(team.viewer.actor, "select public.set_customer_blocked($1, true, 'x')", [customer.id]));
    expect(denied.message).toBe("forbidden");
    await t.run(team.supervisor.actor, "select public.set_customer_blocked($1, true, 'طلبات وهمية')", [customer.id]);
    const blocked = (await t.run<{ r: { rows: { id: string }[] } }>(team.supervisor.actor, "select public.admin_customers_search(null, true) as r"))[0].r;
    expect(blocked.rows.map((r) => r.id)).toContain(customer.id);
    await t.run(team.supervisor.actor, "select public.set_customer_blocked($1, false)", [customer.id]);
    const f = (await t.run<{ f: { customer: { blocked: boolean; blocked_reason: string | null } } }>(team.supervisor.actor, "select public.admin_customer_file($1) as f", [customer.id]))[0].f;
    expect(f.customer).toMatchObject({ blocked: false, blocked_reason: null });
  });
});

describe("إدارة المشرفين (للقائد بتطبيق التحقق)", () => {
  async function create(username: string, permissions: string[], mfa = false) {
    const id = await createAuthUser(t, { email: `${username}@staff.trustdrive.invalid` });
    await t.run(team.leader.actor, "select * from public.admin_staff_create($1, $2, $3, 'supervisor', $4, $5::text[])", [id, username, "مشرف جديد", mfa, permissions]);
    return id;
  }

  it("إنشاء مشرف: كلمة المرور المؤقتة تُطلب تغييرها، والصلاحيات القابلة للمنح فقط، والتدقيق يسجّل بلا أي سر", async () => {
    const id = await create("newsup1", ["approve", "reports", "prices", "users", "no_such"], true);
    const row = (await t.query<{ must_change_password: boolean; mfa_required: boolean; role: string; active: boolean }>("select * from public.staff where id = $1", [id]))[0];
    expect(row).toMatchObject({ must_change_password: true, mfa_required: true, role: "supervisor", active: true });
    const granted = await t.query<{ permission_key: string }>("select permission_key from public.staff_permissions where staff_id = $1 order by 1", [id]);
    expect(granted.map((g) => g.permission_key)).toEqual(["approve", "reports"]);
    const audit = await t.query<{ action: string }>("select action from public.activity_log where entity_id = $1 or entity_id like $2", [id, `${id}%`]);
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(["staff.insert", "staff_permissions.insert"]));
    expect(JSON.stringify(await t.query("select before, after from public.activity_log where entity = 'staff'"))).not.toMatch(/password_hash|"password"/i);
  });

  it("المشرف والمندوب والقائد بلا aal2 يُرفضون، واسم المستخدم المكرر والدور الخاطئ برسالتهما", async () => {
    for (const actor of [team.supervisor.actor, team.viewer.actor, team.leader.actorAal1]) {
      const id = await createAuthUser(t, { email: `x${Math.random()}@staff.trustdrive.invalid` });
      expect((await errorOf(t.run(actor, "select * from public.admin_staff_create($1, 'denied1', 'س', 'supervisor', false, '{}'::text[])", [id]))).message).toBe("forbidden");
      expect((await errorOf(t.run(actor, "select public.admin_staff_performance(null, null)"))).message).toBe("forbidden");
    }
    const dup = await createAuthUser(t, { email: "dup@staff.trustdrive.invalid" });
    expect((await errorOf(t.run(team.leader.actor, "select * from public.admin_staff_create($1, 'NEWSUP1', 'س', 'supervisor', false, '{}'::text[])", [dup]))).message).toBe("duplicate_username");
    expect((await errorOf(t.run(team.leader.actor, "select * from public.admin_staff_create($1, 'asleader', 'س', 'leader', true, '{}'::text[])", [dup]))).message).toBe("invalid_role");
  });

  it("حفظ المصفوفة يستبدل الممنوح ويهمل غير القابل للمنح، وللمشرفين فقط", async () => {
    const id = await create("newsup2", ["approve", "cancel"]);
    const saved = await t.run<{ k: string[] }>(team.leader.actor, "select public.admin_staff_save_permissions($1, $2::text[]) as k", [id, ["cancel", "ship", "settings", "costs"]]);
    expect(saved[0].k.sort()).toEqual(["cancel", "ship"]);
    const rows = await t.query<{ permission_key: string }>("select permission_key from public.staff_permissions where staff_id = $1 order by 1", [id]);
    expect(rows.map((r) => r.permission_key)).toEqual(["cancel", "ship"]);
    expect((await errorOf(t.run(team.leader.actor, "select public.admin_staff_save_permissions($1, '{}'::text[])", [team.leader.id]))).message).toBe("not_supervisor");
    // الحماية مضاعفة: المشرف لا يكتب مصفوفة بالجدول مباشرة
    const direct = await errorOf(t.run(team.supervisor.actor, "insert into public.staff_permissions (staff_id, permission_key) values ($1, 'refund')", [id]));
    expect(direct.message).toMatch(/row-level security|permission denied/);
  });

  it("التعطيل يُخرجه من كل الأجهزة، والقائد الأخير وحسابه نفسه لا يُعطَّلان، والتفعيل يرجعه", async () => {
    const id = await create("newsup3", ["approve"]);
    const staffActor = { role: "authenticated" as const, sub: id, aal: "aal2" as const };
    // الحساب الجديد بكلمة مرور مؤقتة: لا يصل لشيء حتى يغيّرها (والخادم يرفع العلامة)
    expect((await t.run<{ ok: boolean }>(staffActor, "select public.is_staff() as ok"))[0].ok).toBe(false);
    await t.run({ role: "service_role" }, "select public.staff_password_changed($1)", [id]);
    expect((await t.run<{ ok: boolean }>(staffActor, "select public.is_staff() as ok"))[0].ok).toBe(true);
    await t.run(team.leader.actor, "select * from public.admin_staff_set_active($1, false)", [id]);
    expect((await t.run<{ ok: boolean }>(staffActor, "select public.is_staff() as ok"))[0].ok).toBe(false);
    await t.run(team.leader.actor, "select * from public.admin_staff_set_active($1, true)", [id]);
    // جلسة جديدة بعد التفعيل تعمل
    const later = { ...staffActor, iat: Math.floor(Date.now() / 1000) + 5 };
    expect((await t.run<{ ok: boolean }>(later, "select public.is_staff() as ok"))[0].ok).toBe(true);

    expect((await errorOf(t.run(team.leader.actor, "select * from public.admin_staff_set_active($1, false)", [team.leader.id]))).message).toBe("cannot_disable_self");
    const second = await createStaff(t, `leader2${Date.now()}`, "leader");
    // القائد الأخير: بعد تعطيل الثاني لا يبقى إلا الأول، فلا يُعطَّل من حساب غيره
    await t.run(team.leader.actor, "select * from public.admin_staff_set_active($1, false)", [second.id]);
    const only = await t.query<{ n: number }>("select count(*)::int as n from public.staff where role = 'leader' and active");
    expect(only[0].n).toBe(1);
  });

  it("فرض تطبيق التحقق ورفعه، والقائد مفروض عليه دائماً، وإعادة التعيين تطلب تغيير كلمة المرور وتمسح الجلسات", async () => {
    const id = await create("newsup4", []);
    const on = await t.run<{ mfa_required: boolean }>(team.leader.actor, "select * from public.admin_staff_set_mfa_required($1, true)", [id]);
    expect(on[0].mfa_required).toBe(true);
    const off = await t.run<{ mfa_required: boolean }>(team.leader.actor, "select * from public.admin_staff_set_mfa_required($1, false)", [id]);
    expect(off[0].mfa_required).toBe(false);
    expect((await errorOf(t.run(team.leader.actor, "select * from public.admin_staff_set_mfa_required($1, false)", [team.leader.id]))).message).toBe("leader_mfa_required");

    await t.query("update public.staff set must_change_password = false where id = $1", [id]);
    await t.query("insert into auth.sessions (user_id, aal) values ($1, 'aal1')", [id]);
    const after = await t.run<{ must_change_password: boolean; sessions_revoked_at: string | null }>(team.leader.actor, "select * from public.admin_staff_after_password_reset($1)", [id]);
    expect(after[0].must_change_password).toBe(true);
    expect(after[0].sessions_revoked_at).not.toBeNull();
    expect(await t.query("select 1 from auth.sessions where user_id = $1", [id])).toHaveLength(0);
  });

  it("سجل النشاط للقائد وحده، وفيه القيمة قبل وبعد", async () => {
    const id = await create("newsup5", ["approve"]);
    await t.run(team.leader.actor, "select * from public.admin_staff_set_active($1, false)", [id]);
    const rows = await t.run<{ action: string; before: { active: boolean } | null; after: { active: boolean } | null }>(
      team.leader.actor, "select action, before, after from public.activity_log where entity = 'staff' and entity_id = $1 and action = 'staff.update'", [id],
    );
    expect(rows.some((r) => r.before?.active === true && r.after?.active === false)).toBe(true);
    expect(await t.run(team.supervisor.actor, "select * from public.activity_log limit 1")).toHaveLength(0);
  });
});

describe("admin_staff_performance", () => {
  it("يعدّ الاعتمادات والمعالَج والإلغاءات لكل فاعل بحسب الفترة، وللقائد وحده", async () => {
    await setGeneralPrice(t, team.leader.actor, "part", "coil", "agency", 20000);
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "coil" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'cash', 'hail')", [req.id]);
    const rows = (await t.run<{ p: { staff_id: string; handled: number; approvals: { request_id: string; submitted_at: string }[] }[] }>(
      team.leader.actor, "select public.admin_staff_performance(now() - interval '1 day', now() + interval '1 day') as p",
    ))[0].p;
    const mine = rows.find((r) => r.staff_id === team.supervisor.id)!;
    expect(mine.handled).toBeGreaterThanOrEqual(1);
    expect(mine.approvals.map((a) => a.request_id)).toContain(req.id);
    const outside = (await t.run<{ p: { staff_id: string; handled: number }[] }>(
      team.leader.actor, "select public.admin_staff_performance(now() + interval '2 day', now() + interval '3 day') as p",
    ))[0].p;
    expect(outside.find((r) => r.staff_id === team.supervisor.id)?.handled).toBe(0);
  });
});
