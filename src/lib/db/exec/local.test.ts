/**
 * المنفّذ المحلي: ترجمة المواصفات إلى SQL بمعاملات، وأنواع رجوع rpc الثلاثة كما يرجعها PostgREST،
 * وRLS بدور المنفّذ ومطالباته، والكتابات، والأخطاء بالرسالة والرمز.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootLocalDb, localClaims, type LocalDb } from "../local/instance";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "../local/fixtures";
import { claimsFor } from "../sql/harness";
import {
  buildDelete,
  buildInsert,
  buildRpc,
  buildSelect,
  buildUpdate,
  createLocalExecutor,
  functionInfo,
  parseRpcRows,
  type LocalCatalog,
} from "./local";
import { DbError, eq, inList, isNull, type Actor } from "./types";

const CATALOG: LocalCatalog = {
  tables: new Map([
    [
      "faq",
      new Map([
        ["id", { name: "id", type: "text", typname: "text", category: "S" }],
        ["scopes", { name: "scopes", type: "text[]", typname: "_text", category: "A" }],
        ["q", { name: "q", type: "text", typname: "text", category: "S" }],
        ["sort", { name: "sort", type: "integer", typname: "int4", category: "N" }],
        ["meta", { name: "meta", type: "jsonb", typname: "jsonb", category: "U" }],
      ]),
    ],
  ]),
  functions: new Map([
    ["resolve_price", { name: "resolve_price", returns: "composite", args: [
      { name: "p_item_type", type: "text", required: true },
      { name: "p_item_ref", type: "text", required: true },
      { name: "p_grade", type: "text", required: false },
      { name: "p_generation_id", type: "text", required: false },
    ] }],
    ["is_staff", { name: "is_staff", returns: "scalar", args: [] }],
  ]),
};

describe("ترجمة المواصفات إلى SQL", () => {
  it("select: الأعمدة والمرشحات كلها والترتيب والحدود، والقيم معاملات", () => {
    const q = buildSelect(
      "faq",
      {
        columns: ["id", "q"],
        filters: [
          eq("id", "a"),
          { column: "sort", op: "neq", value: 2 },
          { column: "sort", op: "gt", value: 1 },
          { column: "sort", op: "gte", value: 1 },
          { column: "sort", op: "lt", value: 9 },
          { column: "sort", op: "lte", value: 9 },
          inList("id", ["a", "b"]),
          isNull("q"),
          { column: "q", op: "is", value: true },
          { column: "q", op: "like", value: "*مكيف*" },
          { column: "q", op: "ilike", value: "%x%" },
          { column: "scopes", op: "contains", value: ["home"] },
          { column: "meta", op: "contains", value: { a: 1 } },
        ],
        order: [{ column: "sort" }, { column: "id", ascending: false, nullsFirst: true }],
        limit: 10,
        offset: 20,
      },
      CATALOG,
    );
    expect(q.sql).toBe(
      'select row_to_json(_t)::text as j from (select "id", "q" from public."faq" where "id" = $1 and "sort" <> $2 and "sort" > $3 and "sort" >= $4 and "sort" < $5 and "sort" <= $6 and "id" in ($7, $8) and "q" is null and "q" is true and "q" like $9 and "q" ilike $10 and "scopes" @> $11 and "meta"::jsonb @> $12::jsonb order by "sort" asc, "id" desc nulls first limit 10 offset 20) as _t',
    );
    expect(q.params).toEqual(["a", 2, 1, 1, 9, 9, "a", "b", "%مكيف%", "%x%", ["home"], '{"a":1}']);
  });

  it("eq وneq بقيمة null ← is null وis not null، وin الفارغة ← false", () => {
    const q = buildSelect("faq", { filters: [eq("q", null), { column: "q", op: "neq", value: null }, inList("id", [])] }, CATALOG);
    expect(q.sql).toContain('where "q" is null and "q" is not null and false');
    expect(q.params).toEqual([]);
  });

  it("الأسماء من الفهرس فقط: جدول أو عمود غير معروف يُرفض قبل أي SQL", () => {
    expect(() => buildSelect("nope", {}, CATALOG)).toThrow(DbError);
    expect(() => buildSelect("faq", { columns: ['q" from x; --' as "q"] }, CATALOG)).toThrow(/unknown_column/);
    expect(() => buildSelect("faq", { filters: [eq("evil;drop", 1)] }, CATALOG)).toThrow(/unknown_column/);
    expect(() => buildSelect("faq", { order: [{ column: "nope" }] }, CATALOG)).toThrow(/unknown_column/);
    expect(() => buildSelect("faq", { limit: -1 }, CATALOG)).toThrow(/invalid_range/);
    expect(() => buildSelect("faq", { filters: [inList("id", ["a", null])] }, CATALOG)).toThrow(/invalid_filter/);
    expect(() => buildSelect("faq", { filters: [{ column: "meta", op: "contains", value: [1] }] }, CATALOG)).toThrow(/invalid_filter/);
  });

  it("insert بمجموعة لكل شكل صف، والعمود الغائب افتراضي، وupsert بتحديث غير أعمدة القيد", () => {
    const [one, two] = buildInsert("faq", [{ id: "a", q: "س" }, { id: "b", q: "ص" }, { id: "c" }], CATALOG);
    expect(one.sql).toBe(
      'with _w as (insert into public."faq" ("id", "q") select "id", "q" from json_populate_recordset(null::public."faq", $1::json) returning *) select row_to_json(_w)::text as j from _w',
    );
    expect(JSON.parse(one.params[0] as string)).toEqual([{ id: "a", q: "س" }, { id: "b", q: "ص" }]);
    expect(two.sql).toContain('insert into public."faq" ("id") select "id"');
    const [up] = buildInsert("faq", [{ id: "a", q: "س", sort: 1 }], CATALOG, ["id"]);
    expect(up.sql).toContain('on conflict ("id") do update set "q" = excluded."q", "sort" = excluded."sort" returning *');
    // حمولة بأعمدة القيد وحدها: do update (كما يكتب PostgREST) لا do nothing، فيرجع الصف الموجود
    const keysOnly = buildInsert("faq", [{ id: "a" }], CATALOG, ["id"]);
    expect(keysOnly[0].sql).toContain('on conflict ("id") do update set "id" = excluded."id" returning *');
    expect(keysOnly[0].sql).not.toContain("do nothing");
  });

  it("update وdelete: المرشحات على الجدول الهدف بعد معامل القيم، وبلا مرشح يُرفضان", () => {
    const u = buildUpdate("faq", { q: "جديد", sort: undefined }, [eq("id", "a")], CATALOG);
    expect(u.sql).toBe(
      'with _w as (update public."faq" as _t set "q" = _p."q" from json_populate_record(null::public."faq", $1::json) as _p where _t."id" = $2 returning _t.*) select row_to_json(_w)::text as j from _w',
    );
    expect(u.params).toEqual(['{"q":"جديد"}', "a"]);
    expect(buildDelete("faq", [eq("id", "a")], CATALOG).sql).toBe(
      'with _w as (delete from public."faq" as _t where _t."id" = $1 returning 1) select count(*)::int as n from _w',
    );
    expect(() => buildUpdate("faq", { q: "x" }, [], CATALOG)).toThrow(/filters_required/);
    expect(() => buildDelete("faq", [], CATALOG)).toThrow(/filters_required/);
    expect(() => buildUpdate("faq", {}, [eq("id", "a")], CATALOG)).toThrow(/empty_patch/);
  });

  it("rpc بمعاملات مسماة من json_to_record بأنواع الدالة، والغائب يأخذ قيمته الافتراضية", () => {
    const r = buildRpc("resolve_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: undefined }, CATALOG);
    expect(r.sql).toBe(
      'select row_to_json(_r)::text as j from json_to_record($1::json) as _a("p_item_type" text, "p_item_ref" text), lateral public."resolve_price"("p_item_type" => _a."p_item_type", "p_item_ref" => _a."p_item_ref") as _r',
    );
    expect(r.params).toEqual(['{"p_item_type":"part","p_item_ref":"alternator"}']);
    expect(buildRpc("is_staff", {}, CATALOG).sql).toBe('select to_json(public."is_staff"())::text as j');
    expect(() => buildRpc("resolve_price", { p_item_type: "part" }, CATALOG)).toThrow(/missing_argument/);
    expect(() => buildRpc("resolve_price", { p_item_type: "part", p_item_ref: "x", p_evil: 1 }, CATALOG)).toThrow(/unknown_argument/);
    expect(() => buildRpc("_shipping_quote", {}, CATALOG)).toThrow(/unknown_function/);
  });

  it("شكل نوع الرجوع من pg_proc: صف مركّب، وsetof، وقيمة، وvoid", () => {
    const base = { name: "f", nargs: 1, ndefaults: 0, arg_names: ["p"], arg_modes: [], arg_types: ["text"] };
    expect(functionInfo({ ...base, returns_set: false, ret_typtype: "c", ret_typname: "requests" }).returns).toBe("composite");
    expect(functionInfo({ ...base, returns_set: true, ret_typtype: "c", ret_typname: "request_items" }).returns).toBe("set_composite");
    expect(functionInfo({ ...base, returns_set: true, ret_typtype: "b", ret_typname: "int4" }).returns).toBe("set_scalar");
    expect(functionInfo({ ...base, returns_set: false, ret_typtype: "b", ret_typname: "jsonb" }).returns).toBe("scalar");
    expect(functionInfo({ ...base, returns_set: false, ret_typtype: "p", ret_typname: "void" }).returns).toBe("void");
    expect(functionInfo({ ...base, nargs: 2, ndefaults: 1, arg_names: ["a", "b"], arg_types: ["text", "text"], returns_set: false, ret_typtype: "b", ret_typname: "bool" }).args).toEqual([
      { name: "a", type: "text", required: true },
      { name: "b", type: "text", required: false },
    ]);
    expect(parseRpcRows([{ j: '{"a":1}' }], "composite")).toEqual({ a: 1 });
    expect(parseRpcRows([{ j: '{"a":1}' }, { j: '{"a":2}' }], "set_composite")).toEqual([{ a: 1 }, { a: 2 }]);
    expect(parseRpcRows([], "set_scalar")).toEqual([]);
    expect(parseRpcRows([{ j: null }], "scalar")).toBeNull();
    expect(parseRpcRows([{ j: "true" }], "void")).toBeNull();
  });

  it("مطالبات الجلسة بنفس شكل الاختبارات (claimsFor)", () => {
    const actors: Actor[] = [
      { role: "anon" },
      { role: "service_role" },
      { role: "authenticated", sub: "00000000-0000-4000-8000-000000000001", aal: "aal2", iat: 1_800_000_000, phone: "966500000001" },
    ];
    for (const actor of actors) expect(localClaims(actor, 1_800_000_000)).toEqual(claimsFor(actor, 1_800_000_000));
  });
});

describe("المنفّذ على قاعدة PGlite", () => {
  let db: LocalDb;
  const exec = (actor: Actor) => createLocalExecutor(actor, { db });
  const customer = (index: number): Actor => {
    const phone = LOCAL_TEST_PHONES[index];
    return { role: "authenticated", sub: localTestUserId(phone)!, phone: authPhone(phone) };
  };
  const supervisor2 = LOCAL_STAFF.find((s) => s.username === "supervisor2")!;

  beforeAll(async () => {
    db = await bootLocalDb();
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  it("select يرجع JSON كما PostgREST: الأوقات نص ISO والمصفوفات مصفوفات", async () => {
    const rows = await exec({ role: "anon" }).select("faq", { columns: ["id", "scopes", "updated_at"], order: [{ column: "sort" }], limit: 2 });
    expect(rows).toHaveLength(2);
    expect(Array.isArray(rows[0].scopes)).toBe(true);
    expect(rows[0].updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?\+00:00$/);
    expect(await exec({ role: "anon" }).count("faq", [{ column: "scopes", op: "contains", value: ["home"] }])).toBeGreaterThan(0);
    expect(await exec({ role: "anon" }).selectOne("grades", { filters: [eq("key", "first")] })).toMatchObject({ key: "first" });
    expect(await exec({ role: "anon" }).selectOne("grades", { filters: [eq("key", "nope")] })).toBeNull();
  });

  it("rpc: صف مركّب ← كائن، وقيمة ← قيمة، وjsonb ← JSON، وvoid ← null", async () => {
    const anon = exec({ role: "anon" });
    const general = await anon.rpc("resolve_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency" });
    expect(general).toMatchObject({ price: 85000, scope: "general", warranty_months: 6 });
    const specific = await anon.rpc("resolve_price", {
      p_item_type: "part",
      p_item_ref: "alternator",
      p_grade: "agency",
      p_generation_id: "toyota-land-cruiser-j200",
    });
    expect(specific).toMatchObject({ price: 120000, scope: "generation" });
    const none = await anon.rpc("resolve_price", { p_item_type: "part", p_item_ref: "starter", p_grade: "first" });
    expect(none).toEqual({ price: null, warranty_months: null, available: null, scope: null, price_id: null });
    expect(await anon.rpc("resolve_warranty", { p_part_key: "alternator", p_grade: "agency" })).toBeNull();
    expect(await anon.rpc("public_setting", { p_key: "hours" })).toMatchObject({ closed_weekdays: [5] });
    expect(await anon.rpc("public_setting", { p_key: "deposit_percent" })).toBeNull();
    expect(await anon.rpc("is_staff", {})).toBe(false);
    // الطلب المفقود للعميل المسجل وللخادم: الزائر لا ينفّذ الدالة مباشرة
    await expect(anon.rpc("log_demand_gap", { p_entry: { reason: "no_result", query: "قطعة اختبار" } })).rejects.toMatchObject({ code: "42501" });
    const service = createLocalExecutor({ role: "service_role" });
    expect(await service.rpc("log_demand_gap", { p_entry: { reason: "no_result", query: "قطعة اختبار" } })).toBeNull();
  });

  it("rpc setof ← مصفوفة صفوف (add_request_items)", async () => {
    await exec(customer(2)).rpc("ensure_customer", { p_name: "عميل اختبار" });
    const order = await exec(customer(2)).rpc("submit_order", {
      payload: {
        idempotency_key: `setof-${Date.now()}`,
        kind: "part",
        customer_name: "عميل اختبار",
        items: [{ item_type: "part", item_ref: "alternator", grade: "agency", quantity: 1, vehicle: { vehicle_slug: null, generation_id: null, label: "سيارة" } }],
        fulfillment: "fit",
        consent: { order_messages: true, text: "أوافق" },
      },
    });
    const sup = { role: "authenticated", sub: supervisor2.id, email: staffEmail(supervisor2.username) } as const;
    const added = await exec(sup).rpc("add_request_items", { p_request: order.id, p_items: [{ item_type: "part", item_ref: "starter", grade: "first" }] });
    expect(Array.isArray(added)).toBe(true);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ request_id: order.id, item_ref: "starter", grade: "first" });
  });

  it("RLS: الزائر لا يقرأ الطلبات، والعميل يرى طلبه فقط، والموظف يرى الكل", async () => {
    const a = customer(0);
    const b = customer(1);
    const submit = (actor: Actor, key: string) =>
      exec(actor).rpc("submit_order", {
        payload: {
          idempotency_key: key,
          kind: "part",
          customer_name: "عميل اختبار",
          items: [{ item_type: "part", item_ref: "headlamp", grade: "agency", quantity: 1, vehicle: { vehicle_slug: null, generation_id: null, label: "سيارة" } }],
          fulfillment: "pickup",
          consent: { order_messages: true, text: "أوافق" },
        },
      });
    await exec(a).rpc("ensure_customer", { p_name: "أ" });
    await exec(b).rpc("ensure_customer", { p_name: "ب" });
    const mine = await submit(a, `rls-a-${Date.now()}`);
    const theirs = await submit(b, `rls-b-${Date.now()}`);

    await expect(exec({ role: "anon" }).select("requests")).rejects.toMatchObject({ code: "42501" });
    const seen = await exec(a).select("requests", { columns: ["id", "customer_id"] });
    expect(seen.map((r) => r.id)).toContain(mine.id);
    expect(seen.map((r) => r.id)).not.toContain(theirs.id);
    expect(seen.every((r) => r.customer_id === (a as { sub: string }).sub)).toBe(true);
    const staff = await exec(localLeaderActor()).select("requests", { columns: ["id"] });
    expect(staff.map((r) => r.id)).toEqual(expect.arrayContaining([mine.id, theirs.id]));
  });

  it("الكتابة المباشرة بحدود RLS: العميل يضيف عنوانه ولا يعدّله ولا يحذفه مباشرة، ولا يكتب لغيره", async () => {
    const a = customer(3);
    await exec(a).rpc("ensure_customer", { p_name: "عميل عنوان" });
    const sub = (a as { sub: string }).sub;
    const [address] = await exec(a).insert("addresses", {
      customer_id: sub,
      city_id: "jazan",
      recipient_name: "مستلم",
      recipient_phone: "0500000004",
      district: "حي",
    });
    expect(address).toMatchObject({ customer_id: sub, city_id: "jazan", is_default: false });
    // العنوان المحفوظ قد يكون عنوان طلب مدفوع: تعديله وحذفه المباشران مسحوبان، والتصحيح بدالة الطلب
    await expect(exec(a).update("addresses", { district: "حي جديد" }, [eq("id", address.id)])).rejects.toMatchObject({ code: "42501" });
    await expect(exec(customer(4)).insert("addresses", { customer_id: sub, city_id: "jazan", recipient_name: "x", recipient_phone: "0500000005" })).rejects.toMatchObject({
      code: "42501",
    });
    await expect(exec(customer(4)).update("addresses", { district: "سرقة" }, [eq("id", address.id)])).rejects.toMatchObject({ code: "42501" });
    const [cart] = await exec(a).upsert("carts", [{ customer_id: sub, items: [] }], "customer_id");
    expect(cart.items).toEqual([]);
    const [cart2] = await exec(a).upsert("carts", [{ customer_id: sub, items: [{ item_type: "part", item_ref: "alternator", grade: "agency", quantity: 2, vehicle: null }] }], "customer_id");
    expect(cart2.items).toHaveLength(1);
    await expect(exec(a).delete("addresses", [eq("id", address.id)])).rejects.toMatchObject({ code: "42501" });
    expect(await exec(a).count("addresses", [eq("customer_id", sub)])).toBe(1);
  });

  it("الأخطاء DbError برسالة الدالة ورمزها: المشرف لا يضع سعراً", async () => {
    const sup = { role: "authenticated", sub: supervisor2.id, email: staffEmail(supervisor2.username) } as const;
    const error = await exec(sup)
      .rpc("set_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency", p_generation_id: null, p_values: { price: 1 } })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DbError);
    expect(error).toMatchObject({ dbMessage: "forbidden", code: "42501" });
    await expect(exec({ role: "anon" }).select("nope" as "faq")).rejects.toMatchObject({ dbMessage: "unknown_table" });
  });

  it("المفتاح السري يتجاوز RLS، وسعر الشراء لا يصل لمشرف", async () => {
    expect(await exec({ role: "service_role" }).count("staff")).toBe(LOCAL_STAFF.length);
    const sup = { role: "authenticated", sub: supervisor2.id, email: staffEmail(supervisor2.username) } as const;
    expect(await exec(sup).select("price_costs")).toEqual([]);
  });
});
