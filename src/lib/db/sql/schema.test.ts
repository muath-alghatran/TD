/**
 * سلامة المخطط والبذرة: RLS على كل جدول، والصلاحيات الصريحة، ودوال داخلية لا يستدعيها العميل، والبذرة
 * تُعاد بلا تكرار وتطابق src/data (وملفها محدَّث)، وأنواع src/lib/db/types.ts محدّثة، وجدول الانتقالات
 * صفوف TRANSITIONS حرفياً، ولا قيم من مسودات docs/data القديمة.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KEY_SETS } from "@/data/key-sets";
import { PART_TYPES } from "@/data/part-types";
import { VEHICLE_GENERATIONS } from "@/data/vehicle-generations";
import { VEHICLES } from "@/data/vehicles";
import { TRANSITIONS } from "@/lib/domain/transitions";
import { buildSeedSql } from "../../../../scripts/db/seed-sql";
import { buildTablesSection, TYPES_FILE_MARKER_END, TYPES_FILE_MARKER_START } from "../../../../scripts/db/types-gen";
import { createCustomer, createStaff, createTestDb, REPO_ROOT, SEED_FILE, type TestDb } from "./harness";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

afterAll(async () => {
  await t?.close();
});

const INTERNAL_FUNCTIONS = [
  "next_counter(text)",
  "hit_rate_limit(text, integer, integer)",
  "log_activity(text, text, text, jsonb, jsonb)",
  "setting(text)",
  "setting_bool(text, boolean)",
  "setting_num(text, numeric)",
  "_enter_stage(uuid, text, text, text, jsonb)",
  "_recalc_request(uuid)",
  "_set_price_row(text, text, text, text, jsonb, text, uuid)",
  "_shipping_quote(jsonb, text, integer, timestamp with time zone)",
  "_issue_maintenance_document(uuid)",
  "_request_event(uuid, text, text, text, jsonb, text, boolean)",
  "_release_reservations(uuid)",
  "_commit_reservations(uuid)",
  "city_ready(text)",
];

describe("RLS والصلاحيات", () => {
  it("RLS مفعّلة على كل جدول في public", async () => {
    const rows = await t.query<{ tablename: string; rowsecurity: boolean }>(
      "select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename",
    );
    expect(rows.length).toBeGreaterThan(70);
    expect(rows.filter((r) => !r.rowsecurity).map((r) => r.tablename)).toEqual([]);
  });

  it("الزائر لا يملك إلا القراءة، ولا شيء على التكاليف والسجلات والعدّادات", async () => {
    const writable = await t.query<{ table_name: string; privilege_type: string }>(
      `select table_name, privilege_type from information_schema.role_table_grants
       where table_schema = 'public' and grantee = 'anon' and privilege_type <> 'SELECT'`,
    );
    expect(writable).toEqual([]);
    for (const table of [
      "price_costs", "request_item_costs", "shipment_costs", "inventory_costs", "agent_task_costs",
      "activity_log", "rate_limits", "invoice_counters", "customers", "requests", "invoices", "staff",
    ]) {
      const rows = await t.query<{ ok: boolean }>("select has_table_privilege('anon', $1, 'select') as ok", [`public.${table}`]);
      expect(rows[0].ok, table).toBe(false);
    }
    for (const table of ["rate_limits", "invoice_counters"]) {
      const rows = await t.query<{ ok: boolean }>("select has_table_privilege('authenticated', $1, 'select') as ok", [`public.${table}`]);
      expect(rows[0].ok, table).toBe(false);
    }
    for (const table of ["prices", "price_costs", "price_history", "price_requests"]) {
      const rows = await t.query<{ ok: boolean }>(
        "select has_table_privilege('authenticated', $1, 'insert') or has_table_privilege('authenticated', $1, 'update') or has_table_privilege('authenticated', $1, 'delete') as ok",
        [`public.${table}`],
      );
      expect(rows[0].ok, table).toBe(false);
    }
  });

  it("الدوال الداخلية لا يستدعيها الزائر ولا العميل، وواجهة الموقع متاحة", async () => {
    for (const fn of INTERNAL_FUNCTIONS) {
      for (const role of ["anon", "authenticated"]) {
        const rows = await t.query<{ ok: boolean }>("select has_function_privilege($1, $2, 'execute') as ok", [role, `public.${fn}`]);
        expect(rows[0].ok, `${role} ${fn}`).toBe(false);
      }
    }
    const err = await t.run({ role: "authenticated", sub: "00000000-0000-4000-8000-000000000099" }, "select 1").then(() => null);
    expect(err).toBeNull();
    for (const fn of ["resolve_price(text, text, text, text)", "quote_shipping(jsonb, text, integer)", "token_invoice(text)", "submit_review(text, jsonb)"]) {
      const rows = await t.query<{ ok: boolean }>("select has_function_privilege('anon', $1, 'execute') as ok", [`public.${fn}`]);
      expect(rows[0].ok, fn).toBe(true);
    }
    const customerOnly = await t.query<{ ok: boolean }>("select has_function_privilege('anon', 'public.submit_order(jsonb)', 'execute') as ok");
    expect(customerOnly[0].ok).toBe(false);
  });

  it("كل دالة security definer بمسار بحث ثابت", async () => {
    const rows = await t.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) as c where c like 'search_path=%')`,
    );
    expect(rows.map((r) => r.proname)).toEqual([]);
  });
});

describe("التخزين", () => {
  it("الحاويات خاصة، والعميل يرفع في مجلده فقط، وفواتير الموردين للقائد وحده", async () => {
    const buckets = await t.query<{ id: string; public: boolean }>("select id, public from storage.buckets order by id");
    expect(buckets).toEqual([
      { id: "catalog", public: false },
      { id: "customer", public: false },
      { id: "leader", public: false },
      { id: "shipping", public: false },
    ]);
    const customer = await createCustomer(t, "0559000001");
    const other = await createCustomer(t, "0559000002");
    await t.run(customer.actor, "insert into storage.objects (bucket_id, name, owner) values ('customer', $1, $2)", [`${customer.id}/istimara.jpg`, customer.id]);
    const foreign = await t.run(customer.actor, "insert into storage.objects (bucket_id, name) values ('customer', $1) returning id", [`${other.id}/x.jpg`]).catch((e: Error) => e);
    expect(foreign).toBeInstanceOf(Error);
    expect(await t.run(other.actor, "select name from storage.objects where bucket_id = 'customer'")).toHaveLength(0);
    const leader = await createStaff(t, "storage-leader", "leader");
    const sup = await createStaff(t, "storage-sup", "supervisor", ["ship"]);
    await t.run(leader.actor, "insert into storage.objects (bucket_id, name) values ('leader', 'invoices/a.pdf')");
    expect(await t.run(sup.actor, "select name from storage.objects where bucket_id = 'leader'")).toHaveLength(0);
    expect(await t.run(sup.actor, "select name from storage.objects where bucket_id = 'customer'")).toHaveLength(1);
  });
});

describe("البذرة", () => {
  it("تطابق src/data في العدد، وأهلية الشحن الأولى من مواصفة الشحن", async () => {
    const count = async (table: string) => (await t.query<{ n: number }>(`select count(*)::int as n from public.${table}`))[0].n;
    expect(await count("part_types")).toBe(PART_TYPES.length);
    expect(await count("vehicles")).toBe(VEHICLES.length);
    expect(await count("vehicle_generations")).toBe(VEHICLE_GENERATIONS.length);
    expect(await count("key_sets")).toBe(KEY_SETS.length);
    expect(await count("cities")).toBe(11);
    expect(await count("origins")).toBe(2);
    const policies = await t.query<{ ship_policy: string }>("select key, ship_policy from public.part_types where key in ('airbag', 'battery', 'freon') order by key");
    expect(policies.map((p) => p.ship_policy)).toEqual(["centre_only", "centre_only", "centre_only"]);
    const boxes = await t.query<{ n: number }>("select count(*)::int as n from public.part_types where default_box is not null");
    expect(boxes[0].n).toBe(0);
  });

  it("لا قيم من مسودات docs/data القديمة: بلا مناطق ولا شرائح ولا ناقلين ولا مخزون ولا ثقة، وكل المدن غير مفعّلة", async () => {
    for (const table of ["fee_zones", "shipping_rates", "carriers", "carrier_pickups", "inventory", "suppliers", "city_lanes", "price_costs"]) {
      const rows = await t.query(`select 1 from public.${table} limit 1`);
      expect(rows, table).toHaveLength(0);
    }
    const cities = await t.query<{ n: number }>(
      "select count(*)::int as n from public.cities where active or fee_zone_id is not null or trust_factor is not null or name_en is not null or carrier_codes <> '{}'",
    );
    expect(cities[0].n).toBe(0);
    const priced = await t.query<{ n: number }>("select count(*)::int as n from public.prices where price is not null or warranty_months is not null");
    expect(priced[0].n).toBe(0);
  });

  it("الإعدادات الأولى: التجربة، والتوصيل مفعّل، والضريبة «غير مسجّل»، وعنوان الفاتورة فارغ", async () => {
    const rows = await t.query<{ key: string; value: unknown }>("select key, value from public.settings");
    const s = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
    expect(s.trial_mode).toBe(true);
    expect(s.city_delivery_enabled).toBe(true);
    expect(s.show_prices).toBe(true);
    expect(s.deposit_percent).toBeNull();
    expect(s.vat).toEqual({ mode: "unregistered", vat_number: null, deregistration_effective_date: null });
    expect((s.center as { invoice_address: string | null }).invoice_address).toBeNull();
    expect(s.outside_hours_offset_hours).toBe(2);
  });

  it("تُعاد بلا تكرار ولا تمسح تعديلات اللوحة", async () => {
    await t.exec("update public.faq set a = 'تعديل من اللوحة' where id = 'bill'");
    const before = await t.query<{ n: number }>("select (select count(*) from public.part_types) + (select count(*) from public.settings) + (select count(*) from public.stage_transitions) + (select count(*) from public.prices) as n");
    await t.exec(readFileSync(SEED_FILE, "utf8"));
    const after = await t.query<{ n: number }>("select (select count(*) from public.part_types) + (select count(*) from public.settings) + (select count(*) from public.stage_transitions) + (select count(*) from public.prices) as n");
    expect(after[0].n).toEqual(before[0].n);
    const faq = await t.query<{ a: string }>("select a from public.faq where id = 'bill'");
    expect(faq[0].a).toBe("تعديل من اللوحة");
  });

  it("supabase/seed.sql محدَّث (npx tsx scripts/db/build-seed.ts)", () => {
    expect(readFileSync(SEED_FILE, "utf8")).toBe(buildSeedSql());
  });

  it("جدول الانتقالات صفوف TRANSITIONS حرفياً", async () => {
    const rows = await t.query<{ kind: string | null; from_stage: string; to_stage: string; permission: string; requires: string[] }>(
      "select kind, from_stage, to_stage, permission, requires from public.stage_transitions order by id",
    );
    expect(rows).toEqual(TRANSITIONS.map((r) => ({ ...r, requires: [...r.requires] })));
  });
});

describe("الأنواع", () => {
  it("src/lib/db/types.ts محدَّث (npx tsx scripts/db/build-types.ts)", async () => {
    const fresh = await createTestDb({ seed: false });
    try {
      const section = await buildTablesSection(fresh);
      const file = readFileSync(`${REPO_ROOT}src/lib/db/types.ts`, "utf8");
      const start = file.indexOf(TYPES_FILE_MARKER_START) + TYPES_FILE_MARKER_START.length;
      const end = file.indexOf(TYPES_FILE_MARKER_END);
      expect(file.slice(start, end).trim()).toBe(section.trim());
    } finally {
      await fresh.close();
    }
  }, 60_000);
});
