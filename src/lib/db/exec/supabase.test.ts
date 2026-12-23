/**
 * المنفّذ فوق supabase-js بعميل مقلّد يسجّل نداءات الباني: ترجمة المواصفات إلى PostgREST، والصفحات،
 * والكتابات، وrpc، والأخطاء.
 */
import { describe, expect, it } from "vitest";
import { createSupabaseExecutor, pgArrayLiteral, PAGE_SIZE, type PostgrestResultLike, type QueryLike, type SupabaseLike } from "./supabase";
import { DbError, eq, ilike, inList, isNull } from "./types";

type Call = [string, ...unknown[]];

/** عميل مقلّد: كل باني يسجّل نداءاته، والنتيجة من دالة تقرأ النداءات */
function mockClient(respond: (calls: Call[]) => PostgrestResultLike = () => ({ data: [], error: null })) {
  const log: Call[][] = [];
  const builder = (calls: Call[]): QueryLike => {
    const chain = (name: string) => (...args: unknown[]) => {
      calls.push([name, ...args]);
      return q;
    };
    const q: QueryLike = {
      select: chain("select"),
      eq: chain("eq"),
      neq: chain("neq"),
      gt: chain("gt"),
      gte: chain("gte"),
      lt: chain("lt"),
      lte: chain("lte"),
      in: chain("in"),
      is: chain("is"),
      like: chain("like"),
      ilike: chain("ilike"),
      contains: chain("contains"),
      filter: chain("filter"),
      not: chain("not"),
      order: chain("order"),
      range: chain("range"),
      then: (resolve, reject) => Promise.resolve(respond(calls)).then(resolve, reject),
    };
    return q;
  };
  const client: SupabaseLike = {
    from(table: string) {
      const calls: Call[] = [["from", table]];
      log.push(calls);
      const start = (name: string) => (...args: unknown[]) => {
        calls.push([name, ...args]);
        return builder(calls);
      };
      return { select: start("select"), insert: start("insert"), update: start("update"), upsert: start("upsert"), delete: start("delete") };
    },
    rpc(fn: string, args?: object) {
      const calls: Call[] = [["rpc", fn, args]];
      log.push(calls);
      return Promise.resolve(respond(calls));
    },
  };
  return { client, log };
}

describe("ترجمة المواصفات إلى PostgREST", () => {
  it("select: الأعمدة والمرشحات كلها والترتيب والحدود", async () => {
    const { client, log } = mockClient(() => ({ data: [{ id: "a" }], error: null }));
    const exec = createSupabaseExecutor(client, { role: "anon" });
    const rows = await exec.select("faq", {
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
        { column: "q", op: "is", value: false },
        { column: "q", op: "like", value: "*مكيف*" },
        ilike("q", "%x%"),
        { column: "scopes", op: "contains", value: ["home", 'a "b"'] },
        { column: "meta", op: "contains", value: { a: 1 } },
        eq("data", { k: 1 }),
      ],
      order: [{ column: "sort" }, { column: "id", ascending: false, nullsFirst: true }],
      limit: 10,
      offset: 20,
    });
    expect(rows).toEqual([{ id: "a" }]);
    expect(log[0]).toEqual([
      ["from", "faq"],
      ["select", "id,q"],
      ["eq", "id", "a"],
      ["neq", "sort", 2],
      ["gt", "sort", 1],
      ["gte", "sort", 1],
      ["lt", "sort", 9],
      ["lte", "sort", 9],
      ["in", "id", ["a", "b"]],
      ["is", "q", null],
      ["is", "q", false],
      ["like", "q", "*مكيف*"],
      ["ilike", "q", "%x%"],
      ["filter", "scopes", "cs", '{"home","a \\"b\\""}'],
      ["contains", "meta", { a: 1 }],
      ["eq", "data", '{"k":1}'],
      ["order", "sort", { ascending: true }],
      ["order", "id", { ascending: false, nullsFirst: true }],
      ["range", 20, 29],
    ]);
  });

  it("eq وneq بقيمة null ← is null وnot is null، وlimit 0 بلا نداء", async () => {
    const { client, log } = mockClient();
    const exec = createSupabaseExecutor(client, { role: "anon" });
    await exec.select("faq", { filters: [eq("q", null), { column: "q", op: "neq", value: null }], limit: 1 });
    expect(log[0].slice(2)).toEqual([
      ["is", "q", null],
      ["not", "q", "is", null],
      ["range", 0, 0],
    ]);
    expect(await exec.select("faq", { limit: 0 })).toEqual([]);
    expect(log).toHaveLength(1);
  });

  it("select بلا limit يقرأ الصفحات حتى صفحة ناقصة", async () => {
    const pages = [PAGE_SIZE, PAGE_SIZE, 3];
    let page = 0;
    const { client, log } = mockClient(() => ({ data: Array.from({ length: pages[page++] }, (_, i) => ({ i })), error: null }));
    const rows = await createSupabaseExecutor(client, { role: "anon" }).select("part_types");
    expect(rows).toHaveLength(PAGE_SIZE * 2 + 3);
    expect(log.map((calls) => calls.at(-1))).toEqual([
      ["range", 0, PAGE_SIZE - 1],
      ["range", PAGE_SIZE, PAGE_SIZE * 2 - 1],
      ["range", PAGE_SIZE * 2, PAGE_SIZE * 3 - 1],
    ]);
  });

  it("limit أكبر من حد الصفحة يُكمل الصفحات حتى الحد (PostgREST يقتطع عند db-max-rows) ويتوقف عند صفحة ناقصة", async () => {
    const answers = [PAGE_SIZE, 500];
    let page = 0;
    const { client, log } = mockClient(() => ({ data: Array.from({ length: answers[page++] }, (_, i) => ({ i })), error: null }));
    const rows = await createSupabaseExecutor(client, { role: "anon" }).select("part_types", { limit: 1500, offset: 10 });
    expect(rows).toHaveLength(PAGE_SIZE + 500);
    expect(log.map((calls) => calls.at(-1))).toEqual([
      ["range", 10, PAGE_SIZE + 9],
      ["range", PAGE_SIZE + 10, PAGE_SIZE + 509],
    ]);
    // صفحة ناقصة قبل الحد توقف القراءة
    let shortPage = 0;
    const short = mockClient(() => ({ data: shortPage++ === 0 ? Array.from({ length: PAGE_SIZE }, (_, i) => ({ i })) : [{ i: 0 }], error: null }));
    expect(await createSupabaseExecutor(short.client, { role: "anon" }).select("part_types", { limit: 5000 })).toHaveLength(PAGE_SIZE + 1);
    expect(short.log).toHaveLength(2);
  });

  it("الأسماء: الجدول والعمود معرّفات بسيطة فلا تدخل صيغة PostgREST، والدالة ومعاملاتها من RPC_ARGS", async () => {
    const { client, log } = mockClient();
    const exec = createSupabaseExecutor(client, { role: "anon" });
    await expect(exec.select("faq", { columns: ["id,secret:customers(*)" as "id"] })).rejects.toMatchObject({ dbMessage: "unknown_column" });
    await expect(exec.select("faq;drop" as "faq")).rejects.toMatchObject({ dbMessage: "unknown_table" });
    await expect(exec.select("faq", { filters: [eq("a.b", 1)] })).rejects.toMatchObject({ dbMessage: "unknown_column" });
    await expect(exec.rpc("_shipping_quote" as "is_staff", {})).rejects.toMatchObject({ dbMessage: "unknown_function" });
    await expect(exec.rpc("resolve_warranty", { p_part_key: "a", p_grade: "agency", p_evil: 1 } as never)).rejects.toMatchObject({ dbMessage: "unknown_argument" });
    await expect(exec.select("faq", { filters: [inList("id", ["a", null])] })).rejects.toMatchObject({ dbMessage: "invalid_filter" });
    expect(log).toEqual([]);
  });

  it("الكتابات: الغائب افتراضي، وupdate وdelete بمرشح إلزامي، وcount وdelete بعدد", async () => {
    const { client, log } = mockClient((calls) => ({ data: [{ ok: true }], error: null, count: calls[1][0] === "delete" ? 2 : 7 }));
    const exec = createSupabaseExecutor(client, { role: "authenticated", sub: "00000000-0000-4000-8000-000000000001" });
    await exec.insert("addresses", { city_id: "jazan" });
    await exec.update("addresses", { district: "حي", street: undefined }, [eq("id", "x")]);
    await exec.upsert("carts", [{ customer_id: "c", items: [] }], "customer_id");
    expect(await exec.delete("addresses", [eq("id", "x")])).toBe(2);
    expect(await exec.count("faq", [eq("id", "a")])).toBe(7);
    expect(log).toEqual([
      [["from", "addresses"], ["insert", [{ city_id: "jazan" }], { defaultToNull: false }], ["select"]],
      [["from", "addresses"], ["update", { district: "حي" }], ["eq", "id", "x"], ["select"]],
      [["from", "carts"], ["upsert", [{ customer_id: "c", items: [] }], { onConflict: "customer_id", defaultToNull: false }], ["select"]],
      [["from", "addresses"], ["delete", { count: "exact" }], ["eq", "id", "x"]],
      [["from", "faq"], ["select", "*", { count: "exact", head: true }], ["eq", "id", "a"]],
    ]);
    await expect(exec.update("addresses", { district: "x" }, [])).rejects.toMatchObject({ dbMessage: "filters_required" });
    await expect(exec.delete("addresses", [])).rejects.toMatchObject({ dbMessage: "filters_required" });
  });

  it("rpc يرسل المعاملات المسماة بلا undefined ويرجع الرد كما هو", async () => {
    const { client, log } = mockClient(() => ({ data: { price: 85000, scope: "general" }, error: null }));
    const exec = createSupabaseExecutor(client, { role: "anon" });
    const out = await exec.rpc("resolve_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency", p_generation_id: undefined });
    expect(out).toEqual({ price: 85000, scope: "general" });
    expect(log[0]).toEqual([["rpc", "resolve_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency" }]]);
  });

  it("خطأ PostgREST وخطأ الشبكة يصيران DbError بالرسالة والرمز", async () => {
    const failing = mockClient(() => ({ data: null, error: { message: "forbidden", code: "42501", details: "prices", hint: null } }));
    const error = await createSupabaseExecutor(failing.client, { role: "anon" })
      .rpc("set_price", { p_item_type: "part", p_item_ref: "a", p_grade: "agency", p_generation_id: null, p_values: {} })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DbError);
    expect(error).toMatchObject({ dbMessage: "forbidden", code: "42501", details: "prices" });
    const offline: SupabaseLike = {
      from: () => {
        throw new Error("لا يُنادى");
      },
      rpc: () => Promise.reject(new TypeError("fetch failed")),
    };
    await expect(createSupabaseExecutor(offline, { role: "anon" }).rpc("is_staff", {})).rejects.toMatchObject({ code: "NETWORK" });
  });

  it("حرفية المصفوفة تقتبس العناصر وتهرّب الشرطة المائلة وعلامة التنصيص", () => {
    expect(pgArrayLiteral(["a", "b c", 'q"t', "x\\y", 3])).toBe('{"a","b c","q\\"t","x\\\\y","3"}');
  });
});
