/**
 * المحاسبة المبسطة في لوحة التحكم (برومت v3.0 §5.8 والقرار 14): دوال 20261216120900_admin_accounting.sql —
 * فاتورتان متزامنتان برقمين متتاليين بلا فجوة، والإشعار الدائن بنوع فاتورته، وتاريخ سريان الإلغاء يغيّر
 * نوع الجديدة فقط، وإغلاق الكاش (المشرف يرسل والقائد يعتمد والنظام يُثبَّت لحظة الاعتماد)، ومطابقة مراجع
 * الرابط اليدوي، والربح التقديري للقائد وحده.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { createTeam, errorOf, newCustomer, setGeneralPrice, submitPartOrder, type Team } from "./fixtures";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  await setGeneralPrice(t, team.leader.actor, "part", "starter", "agency", 115000);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

async function paidRequest(method: "cash" | "manual_link" = "cash", reference: string | null = null) {
  const customer = await newCustomer(t);
  const req = await submitPartOrder(t, customer, { items: [{ item_ref: "starter" }], fulfillment: "pickup" });
  await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
  await t.run(team.supervisor.actor, "select public.confirm_payment($1, $2, 115000, $3)", [req.id, method, reference]);
  return req;
}

async function setVat(value: Record<string, unknown>) {
  await t.query("update public.settings set value = $1::jsonb where key = 'vat'", [JSON.stringify(value)]);
}

const today = async () => (await t.query<{ d: string }>("select to_char(public.riyadh_date(), 'YYYY-MM-DD') as d"))[0].d;

describe("الفواتير", () => {
  it("فاتورتان متزامنتان من حسابين برقمين مختلفين متتاليين بلا فجوة", async () => {
    const a = await paidRequest();
    const b = await paidRequest();
    const [x, y] = await Promise.all([
      t.run<{ number: number }>(team.supervisor.actor, "select number from public.issue_invoice($1)", [a.id]),
      t.run<{ number: number }>(team.leader.actor, "select number from public.issue_invoice($1)", [b.id]),
    ]);
    const nums = [Number(x[0].number), Number(y[0].number)].sort((m, n) => m - n);
    expect(nums[1]).toBe(nums[0] + 1);
    const all = await t.query<{ number: number }>("select number from public.invoices where kind = 'invoice' order by number");
    all.forEach((r, i) => expect(Number(r.number)).toBe(i + 1));
  });

  it("الإشعار الدائن بنوع فاتورته الأصلية، وتاريخ السريان يغيّر نوع الجديدة فقط", async () => {
    await setVat({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: null });
    try {
      const old = await t.run<{ id: string; type: string }>(team.supervisor.actor, "select id, type from public.issue_invoice($1)", [(await paidRequest()).id]);
      expect(old[0].type).toBe("simplified_tax");
      await setVat({ mode: "registered", vat_number: "300000000000003", deregistration_effective_date: await today() });
      const fresh = await t.run<{ type: string; vat_amount: number }>(team.supervisor.actor, "select type, vat_amount from public.issue_invoice($1)", [(await paidRequest()).id]);
      expect(fresh[0]).toEqual({ type: "sales", vat_amount: 0 });
      const still = await t.query<{ type: string }>("select type from public.invoices where id = $1", [old[0].id]);
      expect(still[0].type).toBe("simplified_tax");
      const denied = await errorOf(t.run(team.supervisor.actor, "select public.issue_credit_note($1, 'x')", [old[0].id]));
      expect(denied.message).toBe("forbidden");
      const note = await t.run<{ kind: string; type: string; qr_payload: string | null }>(team.leader.actor, "select kind, type, qr_payload from public.issue_credit_note($1, 'تصحيح')", [old[0].id]);
      expect(note[0]).toMatchObject({ kind: "credit_note", type: "simplified_tax" });
      expect(note[0].qr_payload).toBeTruthy();
    } finally {
      await setVat({ mode: "unregistered", vat_number: null, deregistration_effective_date: null });
    }
  });
});

describe("إغلاق الكاش", () => {
  it("المشرف يرسل المعدود، والنظام يحسب كاشه وحده، ويُعاد قبل الاعتماد، والقائد يعتمد ويثبّت النظام", async () => {
    const day = await today();
    // الاختبارات السابقة سجّلت كاشاً باسم المشرف نفسه: نقيس الفرق
    const base = Number((await t.run<{ s: number }>(team.supervisor.actor, "select public.cash_day_system($1) as s", [day]))[0].s);
    await paidRequest("cash");
    const system = await t.run<{ s: number }>(team.supervisor.actor, "select public.cash_day_system($1) as s", [day]);
    expect(Number(system[0].s)).toBe(base + 115000);
    const other = await errorOf(t.run(team.supervisor.actor, "select public.cash_day_system($1, $2)", [day, team.leader.id]));
    expect(other.message).toBe("forbidden");

    const future = await errorOf(t.run(team.supervisor.actor, "select public.cash_closing_submit(public.riyadh_date() + 1, 100)", []));
    expect(future.message).toBe("invalid_day");
    const neg = await errorOf(t.run(team.supervisor.actor, "select public.cash_closing_submit($1, -5)", [day]));
    expect(neg.message).toBe("invalid_amount");

    const first = await t.run<{ id: string; system: number; counted: number; status: string }>(team.supervisor.actor, "select * from public.cash_closing_submit($1, 100000, 'ناقص')", [day]);
    expect(first[0]).toMatchObject({ system: base + 115000, counted: 100000, status: "submitted" });
    const again = await t.run<{ id: string; counted: number }>(team.supervisor.actor, "select * from public.cash_closing_submit($1, 115000, null)", [day]);
    expect(again[0].id).toBe(first[0].id);
    expect(again[0].counted).toBe(115000);

    // دفعة بعد الإرسال: يثبّت الاعتماد رقم النظام الجديد
    await paidRequest("cash");
    const notLeader = await errorOf(t.run(team.supervisor.actor, "select public.cash_closing_approve($1)", [first[0].id]));
    expect(notLeader.message).toBe("leader_only");
    const approved = await t.run<{ status: string; system: number; approved_by: string }>(team.leader.actor, "select * from public.cash_closing_approve($1)", [first[0].id]);
    expect(approved[0]).toMatchObject({ status: "approved", system: base + 230000, approved_by: team.leader.id });
    const locked = await errorOf(t.run(team.supervisor.actor, "select public.cash_closing_submit($1, 1, null)", [day]));
    expect(locked.message).toBe("closing_approved");
    const twice = await errorOf(t.run(team.leader.actor, "select public.cash_closing_approve($1)", [first[0].id]));
    expect(twice.message).toBe("closing_approved");
  });
});

describe("مطابقة المراجع", () => {
  it("القائد وحده يضع «طوبق» على الرابط اليدوي دون الكاش", async () => {
    await paidRequest("manual_link", "REF-ACC-1");
    const pay = await t.query<{ id: string }>("select id from public.payments where reference = 'REF-ACC-1'");
    const denied = await errorOf(t.run(team.supervisor.actor, "select public.payment_reconcile($1)", [pay[0].id]));
    expect(denied.message).toBe("leader_only");
    const ok = await t.run<{ reconciled_at: string | null; reconciled_by: string | null }>(team.leader.actor, "select * from public.payment_reconcile($1)", [pay[0].id]);
    expect(ok[0].reconciled_at).not.toBeNull();
    expect(ok[0].reconciled_by).toBe(team.leader.id);
    const undone = await t.run<{ reconciled_at: string | null }>(team.leader.actor, "select * from public.payment_reconcile($1, false)", [pay[0].id]);
    expect(undone[0].reconciled_at).toBeNull();
    const cash = await t.query<{ id: string }>("select id from public.payments where method = 'cash' limit 1");
    const bad = await errorOf(t.run(team.leader.actor, "select public.payment_reconcile($1)", [cash[0].id]));
    expect(bad.message).toBe("invalid_entry");
  });
});

describe("الربح التقديري", () => {
  it("للقائد وحده، يطرح تكلفة الشراء والشحن، ويعدّ البنود بلا سعر شراء", async () => {
    const d = await today();
    const denied = await errorOf(t.run(team.supervisor.actor, "select public.profit_report($1, $2)", [d, d]));
    expect(denied.message).toBe("leader_only");
    const bad = await errorOf(t.run(team.leader.actor, "select public.profit_report($1, $2)", [d, "2020-01-01"]));
    expect(bad.message).toBe("invalid_range");

    const req = await paidRequest("cash");
    const item = await t.query<{ id: string }>("select id from public.request_items where request_id = $1 and status = 'active'", [req.id]);
    const before = await t.run<{ r: { rows: { request_id: string; missing_cost: number; purchase_cost: number }[] } }>(team.leader.actor, "select public.profit_report($1, $2) as r", [d, d]);
    expect(before[0].r.rows.find((x) => x.request_id === req.id)).toMatchObject({ missing_cost: 1, purchase_cost: 0 });
    await t.query("insert into public.request_item_costs (request_item_id, purchase_cost) values ($1, 60000)", [item[0].id]);
    const after = await t.run<{ r: { rows: { request_id: string; sales: number; missing_cost: number; purchase_cost: number }[] } }>(team.leader.actor, "select public.profit_report($1, $2) as r", [d, d]);
    expect(after[0].r.rows.find((x) => x.request_id === req.id)).toMatchObject({ sales: 115000, purchase_cost: 60000, missing_cost: 0 });
  });
});
