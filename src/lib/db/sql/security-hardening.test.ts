/**
 * التشديد الأمني (ترحيل 20261222100000_security_hardening.sql، وdocs/report-v3.0.md §12): كل اختبار هنا
 * ثغرة أثبتتها المراجعة بنداء مباشر ثم أُغلقت، فيعيد النداء نفسه ويتأكد أنه مرفوض وأن الطريق السليم يعمل.
 * قفل الدخول وعدّاد المحاولات في staff.test.ts وflows.test.ts، وحالة البند وتجاوز المتبقي في flows وadmin-orders.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStaff, createTestDb, type Actor, type TestDb } from "./harness";
import { addAddress, createTeam, errorOf, newCustomer, setBox, setGeneralPrice, setupJazan, submitPartOrder, type Team } from "./fixtures";

let t: TestDb;
let team: Team;
const SERVICE: Actor = { role: "service_role" };
const ANON: Actor = { role: "anon" };
const VIN = "JTMHX05J704012345";

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  await setupJazan(t);
  await setBox(t, "headlamp", { l: 70, w: 40, h: 35, weight_kg: 3 });
  await setGeneralPrice(t, team.leader.actor, "part", "starter", "agency", 45000);
  await setGeneralPrice(t, team.leader.actor, "part", "headlamp", "agency", 80000);
}, 90_000);

afterAll(async () => {
  await t?.close();
});

const requestRow = async (id: string) => (await t.query<Record<string, unknown>>("select * from public.requests where id = $1", [id]))[0];

/** صف صورة بمسار الرفع الحقيقي لصاحبه */
function mediaInsert(actor: Actor, owner: string, kind: string, bucket: string, path = `${owner}/${kind}/${randomUUID()}.webp`) {
  return t.run<{ id: string }>(
    actor,
    "insert into public.media (bucket, path, alt, kind, uploaded_by) values ($1, $2, 'صورة اختبار', $3, $4) returning id",
    [bucket, path, kind, owner],
  );
}

describe("دوال الخادم لا ينفّذها زائر ولا صاحب جلسة", () => {
  it.each([
    "check_rate_limit(text, text)",
    "staff_login_failed(text, text, text)",
    "staff_login_status(text)",
    "staff_password_changed(uuid)",
    "staff_mark_password_changed()",
    "hit_rate_limit(text, integer, integer)",
  ])("%s للمفتاح السري وحده", async (signature) => {
    const rows = await t.query<{ anon: boolean; auth: boolean; service: boolean }>(
      `select has_function_privilege('anon', $1, 'execute') as anon,
              has_function_privilege('authenticated', $1, 'execute') as auth,
              has_function_privilege('service_role', $1, 'execute') as service`,
      [`public.${signature}`],
    );
    expect(rows[0]).toEqual({ anon: false, auth: false, service: true });
  });

  it("الطلب المفقود: العميل بجلسته والخادم، لا الزائر", async () => {
    const rows = await t.query<{ anon: boolean; auth: boolean }>(
      "select has_function_privilege('anon', 'public.log_demand_gap(jsonb)', 'execute') as anon, has_function_privilege('authenticated', 'public.log_demand_gap(jsonb)', 'execute') as auth",
    );
    expect(rows[0]).toEqual({ anon: false, auth: true });
    const customer = await newCustomer(t);
    await t.run(customer.actor, "select public.log_demand_gap($1::jsonb)", [JSON.stringify({ reason: "no_result", query: "قطعة من عميل" })]);
    expect(await t.query("select 1 from public.demand_gap where query = 'قطعة من عميل'")).toHaveLength(1);
  });

  it("عدّاد الطلب المفقود للزائر: 30 كل 10 دقائق لكل عنوان", async () => {
    const hits: boolean[] = [];
    for (let i = 0; i < 31; i++) {
      hits.push((await t.run<{ ok: boolean }>(SERVICE, "select public.check_rate_limit('demand_gap', 'ip:203.0.113.7') as ok"))[0].ok);
    }
    expect(hits.filter(Boolean)).toHaveLength(30);
    expect(hits[30]).toBe(false);
    expect((await t.run<{ ok: boolean }>(SERVICE, "select public.check_rate_limit('demand_gap', 'ip:203.0.113.8') as ok"))[0].ok).toBe(true);
  });

  it("تغيير كلمة المرور يعلّمه الخادم لموظف نشط فقط", async () => {
    const err = await errorOf(t.run(SERVICE, "select public.staff_password_changed($1)", [randomUUID()]));
    expect(err.message).toBe("forbidden");
  });
});

describe("is_staff لمكتب العمل وحده وبعد تغيير كلمة المرور", () => {
  it("المندوب لا يقرأ الطلبات ولا العملاء ولا العناوين ولا الإعدادات الداخلية", async () => {
    const customer = await newCustomer(t, "عميل لا يراه المندوب");
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const agent = await createStaff(t, `agent${Date.now()}`, "agent");
    for (const actor of [agent.actor, agent.actorAal1]) {
      expect((await t.run<{ ok: boolean }>(actor, "select public.is_staff() as ok"))[0].ok).toBe(false);
      expect(await t.run(actor, "select id from public.requests where id = $1", [req.id])).toHaveLength(0);
      expect(await t.run(actor, "select id from public.customers where id = $1", [customer.id])).toHaveLength(0);
      expect(await t.run(actor, "select id from public.addresses where id = $1", [address])).toHaveLength(0);
      expect(await t.run(actor, "select id from public.request_items where request_id = $1", [req.id])).toHaveLength(0);
      expect(await t.run(actor, "select key from public.settings where not is_public")).toHaveLength(0);
      expect(await t.run(actor, "select id from public.origins")).toHaveLength(0);
    }
    // صفه هو يقرؤه (اللوحة تعرف دوره)، ولا يقرأ صفوف غيره
    const own = await t.run<{ id: string }>(agent.actor, "select id from public.staff");
    expect(own.map((r) => r.id)).toEqual([agent.id]);
    // والمشرف يقرأ كما كان
    expect(await t.run(team.supervisor.actor, "select id from public.requests where id = $1", [req.id])).toHaveLength(1);
  });

  it("جلسة كلمة المرور المؤقتة لا تفتح شيئاً، ولا ترفع علامتها بنفسها", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const temp = await createStaff(t, `temp${Date.now()}`, "supervisor", ["approve", "confirm_payment", "ship"]);
    await t.query("update public.staff set must_change_password = true where id = $1", [temp.id]);
    expect((await t.run<{ ok: boolean }>(temp.actor, "select public.is_staff() as ok"))[0].ok).toBe(false);
    expect((await t.run<{ ok: boolean }>(temp.actor, "select public.has_permission('approve') as ok"))[0].ok).toBe(false);
    expect(await t.run(temp.actor, "select id from public.requests where id = $1", [req.id])).toHaveLength(0);
    expect(await t.run(temp.actor, "select id from public.customers")).toHaveLength(0);
    expect((await errorOf(t.run(temp.actor, "select public.approve_request($1, 'cash')", [req.id]))).message).toBe("forbidden");
    // العلامة لا يكتبها الموظف مباشرة (تعديل صف الموظف للقائد) ولا بالدالة القديمة
    expect(await t.run(temp.actor, "update public.staff set must_change_password = false where id = $1 returning id", [temp.id])).toHaveLength(0);
    expect((await t.query<{ m: boolean }>("select must_change_password as m from public.staff where id = $1", [temp.id]))[0].m).toBe(true);
    expect((await errorOf(t.run(temp.actor, "select public.staff_mark_password_changed()"))).message).toMatch(/permission denied/);
    await t.run(SERVICE, "select public.staff_password_changed($1)", [temp.id]);
    expect(await t.run(temp.actor, "select id from public.requests where id = $1", [req.id])).toHaveLength(1);
  });
});

describe("قفل السعر والدفع", () => {
  it("حالة البند لا تُكتب مباشرة بعد الدفع، والمجموع والفاتورة لا يتغيران", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }, { item_ref: "headlamp" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 125000)", [req.id]);
    for (const status of ["removed", "unavailable"]) {
      const err = await errorOf(t.run(team.supervisor.actor, "update public.request_items set status = $2 where request_id = $1", [req.id, status]));
      expect(err.message).toMatch(/permission denied/);
    }
    expect(await requestRow(req.id)).toMatchObject({ total: 125000, payment_status: "paid" });
    // الأعمدة الأخرى (المطابقة) تبقى كما كانت بصلاحية الاعتماد
    const matched = await t.run(team.supervisor.actor, "update public.request_items set part_number = 'P-9' where request_id = $1 returning id", [req.id]);
    expect(matched).toHaveLength(2);
  });

  it("الدفعة لا تتجاوز المتبقي: العربون ثم الباقي بالضبط، والزيادة تُرفض بالمتبقي في تفصيلها", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    const big = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 99999999)", [req.id]));
    expect(big.message).toBe("amount_exceeds_due");
    expect(big.detail).toBe("45000");
    expect(await t.query("select 1 from public.payments where request_id = $1", [req.id])).toHaveLength(0);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 20000)", [req.id]);
    const over = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 25001)", [req.id]));
    expect(over).toMatchObject({ message: "amount_exceeds_due", detail: "25000" });
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 25000)", [req.id]);
    expect(await requestRow(req.id)).toMatchObject({ payment_status: "paid", stage: "paid" });
    const again = await errorOf(t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 45000)", [req.id]));
    expect(again).toMatchObject({ message: "amount_exceeds_due", detail: "0" });
    const sum = await t.query<{ s: number }>("select sum(amount)::int as s from public.payments where request_id = $1", [req.id]);
    expect(sum[0].s).toBe(45000);
  });

  it("الإرجاع لا يُكتب مباشرة: مبلغ الاسترداد وحالته بدالته", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
    await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'cash', 45000)", [req.id]);
    for (const [from, to] of [["paid", "prep"], ["prep", "ready"], ["ready", "delivered"]]) {
      await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [req.id, from, to]);
    }
    const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1", [req.id]);
    const ret = await t.run<{ id: string }>(customer.actor, "select id from public.submit_return($1, $2::jsonb)", [
      req.id,
      JSON.stringify({ type: "withdrawal", items: [{ request_item_id: item[0].id, quantity: 1 }] }),
    ]);
    for (const actor of [team.supervisor.actor, customer.actor]) {
      const err = await errorOf(t.run(actor, "update public.returns set refund_amount = 4500000, status = 'refunded' where id = $1", [ret[0].id]));
      expect(err.message).toMatch(/permission denied/);
    }
    const row = await t.query<{ status: string; refund_amount: number | null }>("select status, refund_amount from public.returns where id = $1", [ret[0].id]);
    expect(row[0]).toEqual({ status: "submitted", refund_amount: null });
  });
});

describe("صف الصورة بحاويته ومساره ونوعه", () => {
  it("العميل: أنواعه الأربعة في حاويته بمساره، ولا يشير إلى ملف غيره ولا إلى حاوية أخرى", async () => {
    const customer = await newCustomer(t);
    const other = await newCustomer(t);
    const ok = await mediaInsert(customer.actor, customer.id, "istimara", "customer");
    expect(ok).toHaveLength(1);
    const cases: [string, string, string, string?][] = [
      // صف في حاوية الكتالوج (تُخدم للعموم) بنوع عميل
      ["istimara", "catalog", `${customer.id}/istimara/${randomUUID()}.webp`],
      // مسار ملف عميل آخر
      ["istimara", "customer", `${other.id}/istimara/${randomUUID()}.webp`],
      // مسار حر
      ["istimara", "customer", "x/../y.webp"],
      // نوع ليس للعميل
      ["catalog", "catalog", `${customer.id}/catalog/${randomUUID()}.webp`],
      ["package", "shipping", `${customer.id}/package/${randomUUID()}.jpg`],
      ["supplier_invoice", "leader", `${customer.id}/supplier_invoice/${randomUUID()}.jpg`],
      ["document_photo", "catalog", `${customer.id}/document_photo/${randomUUID()}.webp`],
    ];
    for (const [kind, bucket, path] of cases) {
      const err = await errorOf(mediaInsert(customer.actor, customer.id, kind, bucket, path));
      expect(err.message, `${kind} ${bucket} ${path}`).toMatch(/row-level security/);
    }
    // لا يكتب باسم غيره
    const asOther = await errorOf(mediaInsert(customer.actor, other.id, "istimara", "customer"));
    expect(asOther.message).toMatch(/row-level security/);
    // الزائر لا يكتب صفاً أصلاً
    const anon = await errorOf(mediaInsert(ANON, customer.id, "istimara", "customer"));
    expect(anon.message).toMatch(/row-level security|permission denied/);
  });

  it("الموظف: كل نوع بصلاحيته، وفاتورة المورد للقائد وحده كتابةً وقراءةً", async () => {
    const shipper = await createStaff(t, `ship${Date.now()}`, "supervisor", ["ship"]);
    const editor = await createStaff(t, `edit${Date.now()}`, "supervisor", ["edit_content"]);
    expect(await mediaInsert(shipper.actor, shipper.id, "package", "shipping")).toHaveLength(1);
    expect(await mediaInsert(editor.actor, editor.id, "catalog", "catalog")).toHaveLength(1);
    expect((await errorOf(mediaInsert(shipper.actor, shipper.id, "catalog", "catalog"))).message).toMatch(/row-level security/);
    expect((await errorOf(mediaInsert(editor.actor, editor.id, "package", "shipping"))).message).toMatch(/row-level security/);
    expect((await errorOf(mediaInsert(team.viewer.actor, team.viewer.id, "document_photo", "catalog"))).message).toMatch(/row-level security/);
    expect((await errorOf(mediaInsert(team.supervisor.actor, team.supervisor.id, "supplier_invoice", "leader"))).message).toMatch(/row-level security/);
    const invoice = await mediaInsert(team.leader.actor, team.leader.id, "supplier_invoice", "leader");
    expect(await t.run(team.leader.actor, "select id from public.media where id = $1", [invoice[0].id])).toHaveLength(1);
    expect(await t.run(team.supervisor.actor, "select id from public.media where id = $1", [invoice[0].id])).toHaveLength(0);
    // النص البديل لمن يحرر الكتالوج أو المحتوى، لا لكل موظف
    const pic = await mediaInsert(editor.actor, editor.id, "catalog", "catalog");
    expect(await t.run(shipper.actor, "update public.media set alt = 'تخريب' where id = $1 returning id", [pic[0].id])).toHaveLength(0);
    expect(await t.run(editor.actor, "update public.media set alt = 'وصف أدق' where id = $1 returning id", [pic[0].id])).toHaveLength(1);
  });

  it("صورة التقييم من نوع التقييم فقط", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    const token = (
      await t.query<{ token: string }>(
        "insert into public.reviews (request_id, token) values ($1, public.random_token()) on conflict (request_id) do update set token = excluded.token returning token",
        [req.id],
      )
    )[0].token;
    const istimara = await mediaInsert(customer.actor, customer.id, "istimara", "customer");
    const stolen = await errorOf(
      t.run(ANON, "select public.submit_review($1, $2::jsonb)", [token, JSON.stringify({ part_rating: 5, photo_media_id: istimara[0].id })]),
    );
    expect(stolen.message).toBe("unknown_media");
    const junk = await errorOf(t.run(ANON, "select public.submit_review($1, $2::jsonb)", [token, JSON.stringify({ part_rating: 5, photo_media_id: "not-a-uuid" })]));
    expect(junk.message).toBe("unknown_media");
    const photo = await mediaInsert(customer.actor, customer.id, "review", "customer");
    await t.run(ANON, "select public.submit_review($1, $2::jsonb)", [token, JSON.stringify({ part_rating: 5, photo_media_id: photo[0].id })]);
    const saved = await t.query<{ photo_media_id: string }>("select photo_media_id from public.reviews where request_id = $1", [req.id]);
    expect(saved[0].photo_media_id).toBe(photo[0].id);
  });
});

describe("ما لا يكتبه الموقع مباشرة مسحوب", () => {
  it("العنوان يُضاف ولا يُعدَّل ولا يُحذف مباشرة، وتصحيحه بدالة الطلب", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const update = await errorOf(t.run(customer.actor, "update public.addresses set city_id = 'riyadh' where id = $1", [address]));
    expect(update.message).toMatch(/permission denied/);
    const del = await errorOf(t.run(customer.actor, "delete from public.addresses where id = $1", [address]));
    expect(del.message).toMatch(/permission denied/);
    const row = await t.query<{ city_id: string }>("select city_id from public.addresses where id = $1", [address]);
    expect(row[0].city_id).toBe("jazan");
  });

  it("التقييمات لا يقرؤها الزائر، ويقرؤها صاحب الطلب والموظف", async () => {
    const customer = await newCustomer(t);
    const stranger = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.query("insert into public.reviews (request_id, token) values ($1, public.random_token()) on conflict (request_id) do nothing", [req.id]);
    expect((await errorOf(t.run(ANON, "select token from public.reviews"))).message).toMatch(/permission denied/);
    expect(await t.run(stranger.actor, "select id from public.reviews where request_id = $1", [req.id])).toHaveLength(0);
    expect(await t.run(customer.actor, "select id from public.reviews where request_id = $1", [req.id])).toHaveLength(1);
    expect(await t.run(team.supervisor.actor, "select id from public.reviews where request_id = $1", [req.id])).toHaveLength(1);
  });

  it("المصادر: الموقع يقرأ الاسم والمدينة فقط، والأعمدة الداخلية للموظف", async () => {
    const pub = await t.run<{ id: string; name: string }>(ANON, "select id, name, city, sort from public.origins order by sort");
    expect(pub.length).toBeGreaterThan(0);
    const columns = (
      await t.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'origins' order by ordinal_position",
      )
    ).map((c) => c.column_name);
    const internal = columns.filter((c) => !["id", "name", "city", "sort"].includes(c));
    expect(internal.length).toBeGreaterThan(0);
    for (const column of internal) {
      const err = await errorOf(t.run(ANON, `select ${column} from public.origins`));
      expect(err.message, column).toMatch(/permission denied/);
    }
    expect((await errorOf(t.run(ANON, "select * from public.origins"))).message).toMatch(/permission denied/);
    const customer = await newCustomer(t);
    expect(await t.run(customer.actor, "select id from public.origins")).toHaveLength(0);
    expect((await t.run(team.supervisor.actor, "select * from public.origins")).length).toBe(pub.length);
  });

  it("حد تنبيه الهامش للقائد وحده، وباقي الإعدادات الداخلية للموظف", async () => {
    await t.query("update public.settings set value = '35'::jsonb where key = 'margin_alert_percent'");
    expect(await t.run(team.supervisor.actor, "select value from public.settings where key = 'margin_alert_percent'")).toHaveLength(0);
    expect(await t.run(team.viewer.actor, "select value from public.settings where key = 'margin_alert_percent'")).toHaveLength(0);
    expect(await t.run(ANON, "select value from public.settings where key = 'margin_alert_percent'")).toHaveLength(0);
    expect(await t.run(team.leader.actor, "select value from public.settings where key = 'margin_alert_percent'")).toHaveLength(1);
    expect(await t.run(team.supervisor.actor, "select value from public.settings where key = 'deposit_percent'")).toHaveLength(1);
    expect((await t.run<{ v: unknown }>(ANON, "select public.public_setting('margin_alert_percent') as v"))[0].v).toBeNull();
    await t.query("update public.settings set value = 'null'::jsonb where key = 'margin_alert_percent'");
  });
});

describe("شروط وحدود", () => {
  it("«بانتظار بيانات منك» لا يُستأنف بنداء الانتقال مباشرة ولا بلا المطلوب", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.order_request_data($1, array['vin'])", [req.id]);
    // طلب استلام من المركز: لا قاعدة توصيل تطلب الهيكل، لكن المشرف طلبه صراحةً
    const direct = await errorOf(t.run(customer.actor, "select public.transition_request($1, 'awaiting_data', 'requested')", [req.id]));
    expect(direct.message).toBe("condition_failed");
    expect(direct.detail).toBe("data_complete");
    const empty = await t.run<{ stage: string; awaiting_fields: string[] | null }>(customer.actor, "select stage, awaiting_fields from public.customer_resume($1, '{}'::jsonb)", [req.id]);
    expect(empty[0]).toEqual({ stage: "awaiting_data", awaiting_fields: ["vin"] });
    const done = await t.run<{ stage: string }>(customer.actor, "select stage from public.customer_resume($1, $2::jsonb)", [req.id, JSON.stringify({ vin: VIN })]);
    expect(done[0].stage).toBe("requested");
  });

  it("صورة الاستمارة في الاستئناف من نوعها ولصاحبها", async () => {
    const customer = await newCustomer(t);
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
    await t.run(team.supervisor.actor, "select public.order_request_data($1, array['vin'])", [req.id]);
    const review = await mediaInsert(customer.actor, customer.id, "review", "customer");
    const wrong = await errorOf(t.run(customer.actor, "select public.customer_resume($1, $2::jsonb)", [req.id, JSON.stringify({ istimara_media_id: review[0].id })]));
    expect(wrong.message).toBe("unknown_media");
    const istimara = await mediaInsert(customer.actor, customer.id, "istimara", "customer");
    const ok = await t.run<{ stage: string }>(customer.actor, "select stage from public.customer_resume($1, $2::jsonb)", [req.id, JSON.stringify({ istimara_media_id: istimara[0].id })]);
    expect(ok[0].stage).toBe("requested");
  });

  it("عرض رسوم الشحن بحدود السلة: 50 سطراً و20 للكمية", async () => {
    const line = (quantity: number) => ({ item_type: "part", item_ref: "starter", grade: "agency", quantity });
    const huge = await errorOf(t.run(ANON, "select public.quote_shipping($1::jsonb, 'jazan')", [JSON.stringify([line(20000)])]));
    expect(huge.message).toBe("invalid_quantity");
    const many = await errorOf(t.run(ANON, "select public.quote_shipping($1::jsonb, 'jazan')", [JSON.stringify(Array.from({ length: 51 }, () => line(1)))]));
    expect(many.message).toBe("invalid_entry");
    const ok = await t.run<{ q: Record<string, unknown> }>(ANON, "select public.quote_shipping($1::jsonb, 'jazan') as q", [JSON.stringify([line(20)])]);
    expect(ok[0].q).toBeTruthy();
  });

  it("روابط الشحنة https فقط", async () => {
    const customer = await newCustomer(t);
    const address = await addAddress(t, customer, "jazan");
    const req = await submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "jazan", address_id: address, vin: VIN });
    const base = "insert into public.shipments (request_id, kind, origin_id, carrier_id, lane, status, tracking_number, tracking_url) values ($1, 'customer', 'hail', 'test-carrier', 'parcel', 'created', $2, $3)";
    for (const url of ["javascript:alert(1)", "http://track.example/1", "data:text/html,x", "https://track.example/1 onclick=x"]) {
      const err = await errorOf(t.query(base, [req.id, `T-${randomUUID()}`, url]));
      expect(err.message, url).toMatch(/shipments_tracking_url_https/);
    }
    await t.query(base, [req.id, `T-${randomUUID()}`, "https://track.example/1?n=5"]);
    await t.query(base, [req.id, `T-${randomUUID()}`, null]);
    const bad = await errorOf(t.query("update public.shipments set label_url = 'ftp://x/y.pdf', pod_url = 'javascript:1' where request_id = $1", [req.id]));
    expect(bad.message).toMatch(/shipments_(label|pod)_url_https/);
  });

  it("مفتاح القطعة مرجع سعرها: لا يدوّره من يحرر الكتالوج، والقائد يغيّره", async () => {
    // المشرف بصلاحية الكتالوج يغيّر الاسم (وله نسخته)، ولا يغيّر المفتاح
    const rename = await t.run(team.supervisor.actor, "update public.part_types set name = name || ' ' where key = 'starter' returning key");
    expect(rename).toHaveLength(1);
    const swap = await errorOf(t.run(team.supervisor.actor, "update public.part_types set key = 'starter_old' where key = 'starter'"));
    expect(swap).toMatchObject({ message: "leader_only", detail: "part_types key" });
    // مفتاح عليه أسعار لا يُعاد استعماله لصف جديد من غير القائد (أعمدة الشحن بافتراضاتها: لها حارسها)
    const copy = (key: string) =>
      `insert into public.part_types select (jsonb_populate_record(p, '${JSON.stringify({
        key,
        default_box: null,
        ship_policy: "ship",
        separate_carton: false,
        carrier_approval_required: false,
        vin_exempt: false,
      })}'::jsonb)).* from public.part_types p where p.key = 'starter' returning key`;
    await t.query("insert into public.prices (item_type, item_ref, grade, price) values ('part', 'ghost_part', 'agency', 1000)");
    const reuse = await errorOf(t.run(team.supervisor.actor, copy("ghost_part")));
    expect(reuse).toMatchObject({ message: "leader_only", detail: "part_types priced key" });
    const fresh = await t.run<{ key: string }>(team.supervisor.actor, copy("brand_new_part"));
    expect(fresh[0].key).toBe("brand_new_part");
    const services = await errorOf(t.run(team.supervisor.actor, "update public.services set slug = 'alignment-x' where slug = 'alignment'"));
    expect(services.message).toBe("leader_only");
    const offers = await errorOf(t.run(team.supervisor.actor, "update public.tasfiya_offers set slug = slug || '-x'"));
    expect(offers.message).toBe("leader_only");
    const keys = await errorOf(t.run(team.supervisor.actor, "update public.key_sets set id = id || '-x'"));
    expect(keys.message).toBe("leader_only");
    // القائد يغيّر المفتاح (ومعه مسؤولية أسعاره)
    const byLeader = await t.run<{ key: string }>(team.leader.actor, "update public.part_types set key = 'brand_new_part_2' where key = 'brand_new_part' returning key");
    expect(byLeader[0].key).toBe("brand_new_part_2");
  });
});
