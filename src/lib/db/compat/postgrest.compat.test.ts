/**
 * توافق المسار الحقيقي: supabase-js بالمنفّذ الإنتاجي (createSupabaseExecutor) نحو PostgREST على Postgres
 * حقيقي، مقارناً بما يرجعه المنفّذ المحلي (PGlite) لنفس النداء في الملف نفسه: كل عملية تُنفّذ على الجانبين
 * بنفس الترتيب فتتطور الحالتان معاً، ثم يُقارن شكل النتيجة أو الخطأ (code وmessage وdetails عبر toDbError)
 * بعد توحيد ما يتغير حتماً (المعرّفات والأوقات).
 *
 * يُتخطى كله ما لم يوجد PGRST_URL وPGRST_JWT_SECRET (وPG_COMPAT_URL وPG_COMPAT_PSQL لبيانات الاختبار)،
 * فالمجموعة العادية خضراء. التشغيل: scripts/db/pg-compat.sh
 */
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbErrorText, toDbError } from "../errors";
import { createLocalExecutor } from "../exec/local";
import { createSupabaseExecutor, type SupabaseLike } from "../exec/supabase";
import { contains, eq, ilike, inList, isNull, type Actor, type Executor } from "../exec/types";
import { bootLocalDb, type LocalDb } from "../local/instance";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "../local/fixtures";
import { claimsFor } from "../sql/harness";
import { PsqlDb, sqlLiteral } from "./psql-db";

const PGRST_URL = process.env.PGRST_URL;
const JWT_SECRET = process.env.PGRST_JWT_SECRET;
const PG_URL = process.env.PG_COMPAT_URL;
const PSQL = process.env.PG_COMPAT_PSQL ?? "psql";

// ===================================================================================
// الرموز والعملاء
// ===================================================================================

const b64 = (input: Buffer | string) => Buffer.from(input).toString("base64url");

/** رمز HS256 بالمطالبات نفسها التي يبنيها claimsFor في الاختبارات المحلية */
function signJwt(claims: Record<string, unknown>, secret: string): string {
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify(claims));
  return `${head}.${body}.${b64(createHmac("sha256", secret).update(`${head}.${body}`).digest())}`;
}

/** PostgREST يخدم من الجذر، وsupabase-js يضيف /rest/v1 كما تفعل بوابة Supabase فتزيله هنا */
const gatewayFetch: typeof fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  return fetch(url.replace("/rest/v1/", "/"), init);
};

function postgrestExecutor(actor: Actor): Executor {
  const claims = claimsFor(actor);
  if (!claims || !PGRST_URL || !JWT_SECRET) throw new Error("PGRST_URL وPGRST_JWT_SECRET مطلوبان");
  const token = signJwt(claims, JWT_SECRET);
  const client = createClient(PGRST_URL, token, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: gatewayFetch },
  });
  return createSupabaseExecutor(client as unknown as SupabaseLike, actor);
}

// ===================================================================================
// الممثلون (بيانات الاختبار المحلية نفسها على الجانبين)
// ===================================================================================

const staffActor = (username: string, aal: "aal1" | "aal2" = "aal1"): Actor => {
  const s = LOCAL_STAFF.find((x) => x.username === username);
  if (!s) throw new Error(`موظف غير معروف: ${username}`);
  return { role: "authenticated", sub: s.id, aal, email: staffEmail(username) };
};

function customerActor(index: number): Actor {
  const phone = LOCAL_TEST_PHONES[index];
  const sub = localTestUserId(phone);
  if (!sub) throw new Error("رقم اختبار غير معروف");
  return { role: "authenticated", sub, phone: authPhone(phone) };
}

const ANON: Actor = { role: "anon" };
const CUSTOMER = customerActor(0);
const OTHER = customerActor(1);
const SUPERVISOR = staffActor("supervisor");
const SUPERVISOR2 = staffActor("supervisor2");
const LEADER = localLeaderActor();

// ===================================================================================
// الجانبان والمقارنة
// ===================================================================================

type Outcome = { ok: true; value: unknown } | { ok: false; code: string; message: string; details: string | null };
type State = Record<string, string>;

interface Side {
  label: "postgrest" | "pglite";
  exec(actor: Actor): Executor;
  state: State;
}

async function attempt(fn: () => Promise<unknown>): Promise<Outcome> {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    const e = toDbError(error);
    return { ok: false, code: e.code, message: e.message, details: e.details };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:\d{2}|Z)$/;

/** يوحّد المعرّفات (برقم ظهورها) والأوقات (حتماً تتغير) ويُبقي كل شيء غيرها حرفياً */
function normalize(value: unknown, ids: Map<string, number> = new Map()): unknown {
  if (typeof value === "string") {
    if (UUID.test(value)) {
      if (!ids.has(value)) ids.set(value, ids.size + 1);
      return `<id:${ids.get(value)}>`;
    }
    return ISO_TIME.test(value) ? "<ts>" : value;
  }
  if (Array.isArray(value)) return value.map((v) => normalize(v, ids));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v, ids)]));
  }
  return value;
}

const norm = (o: Outcome) => normalize(o);

let rest: Side;
let local: Side;
let localDb: LocalDb;
let psqlDb: PsqlDb;

interface Pair {
  rest: Outcome;
  local: Outcome;
}

/** يشغّل العملية على الجانبين بالترتيب، كلٌّ بحالته (معرّفاته) */
async function pair(actor: Actor, fn: (ex: Executor, state: State) => Promise<unknown>): Promise<Pair> {
  const r = await attempt(() => fn(rest.exec(actor), rest.state));
  const l = await attempt(() => fn(local.exec(actor), local.state));
  return { rest: r, local: l };
}

/** يقارن الجانبين ويرجع نتيجة PostgREST للتحققات الخاصة بالعملية */
function same(p: Pair): Outcome {
  expect(norm(p.rest)).toEqual(norm(p.local));
  return p.rest;
}

function value<T = unknown>(o: Outcome): T {
  if (!o.ok) throw new Error(`كان متوقعاً نجاح العملية، والخطأ: ${o.code} ${o.message}`);
  return o.value as T;
}

function failure(o: Outcome): { code: string; message: string; details: string | null } {
  if (o.ok) throw new Error("كان متوقعاً أن تفشل العملية");
  return o;
}

type Row = Record<string, unknown>;

beforeAll(async () => {
  if (!PGRST_URL || !JWT_SECRET || !PG_URL) return;
  psqlDb = new PsqlDb(PSQL, PG_URL);
  await psqlDb.applyFixtures();
  localDb = await bootLocalDb();
  rest = { label: "postgrest", exec: postgrestExecutor, state: {} };
  local = { label: "pglite", exec: (actor) => createLocalExecutor(actor, { db: localDb }), state: {} };
}, 120_000);

afterAll(async () => {
  await localDb?.close();
});

/** يوم عمل بعد ثلاثة أيام (ليس الجمعة) بتوقيت الرياض */
function bookingDate(): string {
  const d = new Date(Date.now() + 3 * 3600_000 + 3 * 86400_000);
  while (d.getUTCDay() === 5) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const CONSENT = { order_messages: true as const, text: "أوافق على رسائل الطلب على واتساب" };

function partOrder(key: string, itemRef = "alternator", fulfillment: "pickup" | "fit" = "pickup") {
  return {
    idempotency_key: key,
    kind: "part" as const,
    customer_name: "عميل تجربة",
    service_key: itemRef,
    service_label: "قطع",
    items: [
      {
        item_type: "part" as const,
        item_ref: itemRef,
        grade: "agency",
        quantity: 1,
        vehicle: { vehicle_slug: null, generation_id: null, label: "سيارة تجربة" },
      },
    ],
    fulfillment,
    consent: CONSENT,
  };
}

const newKey = (() => {
  let n = 0;
  return (label: string) => `compat-${label}-${++n}-${"0".repeat(8)}`;
})();

// ===================================================================================
// الاختبارات
// ===================================================================================

describe.skipIf(!PGRST_URL || !JWT_SECRET || !PG_URL)("PostgREST الحقيقي مقابل PGlite", () => {
  describe("قراءات الزائر للمحتوى", () => {
    it("eq وin وis null وترتيب وحد وإزاحة وأعمدة محددة", async () => {
      const eqRows = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [eq("key", "alternator")] }))));
      expect(eqRows).toHaveLength(1);
      expect(eqRows[0].synonyms).toEqual(expect.any(Array));
      expect(eqRows[0].updated_at).toMatch(ISO_TIME);

      const inRows = value<Row[]>(
        same(await pair(ANON, (ex) => ex.select("part_types", { filters: [inList("key", ["battery", "starter", "alternator"])], order: [{ column: "key" }] }))),
      );
      expect(inRows.map((r) => r.key)).toEqual(["alternator", "battery", "starter"]);

      const nullRows = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [isNull("near_zone_id")], order: [{ column: "key" }], limit: 7 }))));
      expect(nullRows).toHaveLength(7);

      const nullEq = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [eq("zone_id", null)], order: [{ column: "key" }] }))));
      expect(nullEq.length).toBeGreaterThan(0);

      const page = value<Row[]>(
        same(await pair(ANON, (ex) => ex.select("part_types", { columns: ["key", "name"], order: [{ column: "sort" }, { column: "key", ascending: false }], limit: 5, offset: 10 }))),
      );
      expect(page).toHaveLength(5);
      expect(Object.keys(page[0]).sort()).toEqual(["key", "name"]);

      const desc = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { columns: ["key", "zone_id"], order: [{ column: "zone_id", ascending: false, nullsFirst: true }, { column: "key" }], limit: 3 }))));
      expect(desc[0].zone_id).toBeNull();

      const none = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { limit: 0 }))));
      expect(none).toEqual([]);
    });

    it("ilike وcontains لمصفوفة text[] ولـjsonb، وselectOne وcount", async () => {
      const like = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [ilike("key", "ALTER%")], order: [{ column: "key" }] }))));
      expect(like.length).toBeGreaterThan(0);

      const alt = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [eq("key", "alternator")] }))))[0];
      const synonyms = alt.synonyms as string[];
      const arr = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [contains("synonyms", [synonyms[0]])], order: [{ column: "key" }] }))));
      expect(arr.map((r) => r.key)).toContain("alternator");
      // قيمة بفاصلة وأقواس وعربية داخل حرفية المصفوفة
      same(await pair(ANON, (ex) => ex.select("part_types", { filters: [contains("synonyms", ['a,b', 'c"d', "{e}"])] })));

      const json = value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [contains("default_box", { weight_kg: 7 })] }))));
      expect(json.map((r) => r.key)).toEqual(["alternator"]);

      const one = value<Row>(same(await pair(ANON, (ex) => ex.selectOne("part_types", { filters: [eq("key", "starter")] }))));
      expect(one.key).toBe("starter");
      expect(value(same(await pair(ANON, (ex) => ex.selectOne("part_types", { filters: [eq("key", "no-such")] }))))).toBeNull();

      const all = value<number>(same(await pair(ANON, (ex) => ex.count("part_types"))));
      expect(all).toBeGreaterThan(100);
      const filtered = value<number>(same(await pair(ANON, (ex) => ex.count("part_types", [eq("published", true), isNull("zone_id")]))));
      expect(filtered).toBeLessThan(all);
    });

    it("القراءة بلا حد تكمل الصفحات (جدول أكبر من 1000 صف يُدرَج أولاً)", async () => {
      // الجدول لا يتسع لأكثر من 1000 صف في البذرة، فنُدخل 1105 صفوف في faq بالمفتاح السري عبر PostgREST والمحلي
      const rows = Array.from({ length: 1105 }, (_, i) => ({ id: `bulk-${String(i).padStart(4, "0")}`, scopes: [], q: `س${i}`, a: `ج${i}`, sort: i }));
      same(await pair({ role: "service_role" }, async (ex) => (await ex.insert("faq", rows)).length));
      const read = same(await pair(ANON, async (ex) => (await ex.select("faq", { filters: [ilike("id", "bulk-%")], order: [{ column: "id" }] })).map((r) => r.id)));
      expect(value<string[]>(read)).toHaveLength(1105);
      // limit أكبر من حد PostgREST (db-max-rows) يكمل الصفحات حتى الحد، ومع إزاحة
      const wide = same(await pair(ANON, async (ex) => (await ex.select("faq", { filters: [ilike("id", "bulk-%")], order: [{ column: "id" }], limit: 1500 })).length));
      expect(value<number>(wide)).toBe(1105);
      const capped = same(await pair(ANON, async (ex) => (await ex.select("faq", { filters: [ilike("id", "bulk-%")], order: [{ column: "id" }], limit: 1050, offset: 100 })).length));
      expect(value<number>(capped)).toBe(1005);
      const counted = same(await pair(ANON, (ex) => ex.count("faq", [ilike("id", "bulk-%")])));
      expect(value<number>(counted)).toBe(1105);
      const removed = same(await pair({ role: "service_role" }, (ex) => ex.delete("faq", [ilike("id", "bulk-%")])));
      expect(value<number>(removed)).toBe(1105);
    });

    it("جدول لا يقرؤه الزائر: صفر صفوف أو خطأ صلاحية، والاثنان متطابقان", async () => {
      const p = await pair(ANON, (ex) => ex.select("requests", { limit: 3 }));
      same(p);
      const costs = await pair(ANON, (ex) => ex.select("price_costs", { limit: 3 }));
      same(costs);
      expect(costs.rest.ok ? costs.rest.value : failure(costs.rest).code).toEqual(costs.rest.ok ? [] : "42501");
    });

    it("أعمدة وجداول غير موجودة: خطأ واحد على الجانبين", async () => {
      const col = await pair(ANON, (ex) => ex.select("part_types", { filters: [eq("no_such_column", "x")] }));
      expect(failure(col.rest).code).toBe("42703");
      expect(failure(col.local).code).toBe("42703");
    });
  });

  describe("قيم خاصة في المرشحات وقراءات الموظف", () => {
    it("فواصل وأقواس وعلامات اقتباس وعربية وأوقات بمنطقة داخل in وeq وilike وgt", async () => {
      const odd = ["a,b", "c)d", 'e"f', "(g)", "عربي، ثم", "50%", "x*y", "null", "true", ""];
      expect(value<Row[]>(same(await pair(ANON, (ex) => ex.select("part_types", { filters: [inList("key", odd)] }))))).toEqual([]);
      for (const text of odd) same(await pair(ANON, (ex) => ex.select("part_types", { filters: [eq("name", text)], limit: 2 })));
      same(await pair(ANON, (ex) => ex.select("part_types", { filters: [ilike("name", "%(عربي)%")], limit: 2 })));
      const recent = value<Row[]>(
        same(await pair(ANON, (ex) => ex.select("part_types", { filters: [{ column: "updated_at", op: "gt", value: "2020-01-01T00:00:00+03:00" }], order: [{ column: "key" }], limit: 3 }))),
      );
      expect(recent).toHaveLength(3);
      const none = value<Row[]>(
        same(await pair(ANON, (ex) => ex.select("part_types", { filters: [{ column: "updated_at", op: "lt", value: new Date("2020-01-01T00:00:00Z") as unknown as string }] }))),
      );
      expect(none).toEqual([]);
      same(await pair(ANON, (ex) => ex.select("part_types", { filters: [{ column: "sort", op: "gte", value: 3 }, { column: "sort", op: "lte", value: 6 }, { column: "key", op: "neq", value: "alternator" }, { column: "zone_id", op: "neq", value: null }], order: [{ column: "sort" }, { column: "key" }] })));
      same(await pair(ANON, (ex) => ex.select("part_types", { filters: [{ column: "published", op: "is", value: true }], limit: 2 })));
    });

    it("الموظف يقرأ الطلبات كاملة بأعمدتها، والتصفية والترتيب والعدّ، وأنشطته", async () => {
      const staff = SUPERVISOR;
      const rows = value<Row[]>(same(await pair(staff, (ex) => ex.select("requests", { order: [{ column: "created_at" }, { column: "code" }] }))));
      expect(rows.length).toBeGreaterThanOrEqual(0);
      same(await pair(staff, (ex) => ex.select("requests", { filters: [{ column: "stage", op: "in", value: ["requested", "confirmed"] }], limit: 5 })));
      same(await pair(staff, (ex) => ex.count("requests", [{ column: "stage", op: "neq", value: "cancelled" }])));
      same(await pair(staff, (ex) => ex.select("customers", { limit: 5, order: [{ column: "created_at" }] })));
      same(await pair(staff, (ex) => ex.select("request_items", { limit: 5 })));
      same(await pair(staff, (ex) => ex.select("staff", { order: [{ column: "username" }] })));
      same(await pair(SUPERVISOR2, (ex) => ex.select("activity_log", { limit: 3 })));
    });

    it("دوال بلا نتيجة (void) وقيمة null وصف مركّب فارغ", async () => {
      const token = same(await pair(ANON, (ex) => ex.rpc("token_document", { p_token: "no-such-token-0000000000000000" })));
      expect(value(token)).toBeNull();
      same(await pair(ANON, (ex) => ex.rpc("token_invoice", { p_token: "no-such-token-0000000000000000" })));
      same(await pair(ANON, (ex) => ex.rpc("check_rate_limit", { p_scope: "public_form", p_subject: "compat-one" })));
      same(await pair(ANON, (ex) => ex.rpc("log_demand_gap", { p_entry: { reason: "no_result", query: "اختبار" } })));
    });

    it("فروق معروفة: معامل مطلوب ناقص يُرفض محلياً قبل الإرسال وPostgREST يرفضه بـPGRST202", async () => {
      const p = await pair(SUPERVISOR, (ex) => ex.rpc("transition_request", { p_expected: "requested", p_to: "cancelled" } as never));
      const r = failure(p.rest);
      const l = failure(p.local);
      expect(r.code).toBe("PGRST202");
      expect(l.message).toBe("missing_argument");
      // الاثنان خطأ، والواجهة تعرض النص العام لكليهما
      expect(r.message).not.toBe(l.message);
    });
  });

  describe("الأخطاء والتوثيق على الشبكة", () => {
    function rawExecutor(url: string, token: string): Executor {
      const client = createClient(url, token, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { headers: { Authorization: `Bearer ${token}` }, fetch: gatewayFetch },
      });
      return createSupabaseExecutor(client as unknown as SupabaseLike, ANON);
    }

    it("رمز منتهٍ أو بتوقيع خاطئ أو مشوّه: PGRST301 بنص «سجّل دخولك أول»", async () => {
      const secret = JWT_SECRET ?? "";
      const now = Math.floor(Date.now() / 1000);
      const tokens = [signJwt({ role: "anon", exp: now - 100 }, secret), signJwt({ role: "anon" }, `${secret}-wrong`), "not-a-jwt"];
      for (const token of tokens) {
        const o = await attempt(() => rawExecutor(PGRST_URL ?? "", token).select("part_types", { limit: 1 }));
        expect(failure(o).code).toBe("PGRST301");
        expect(dbErrorText(new (await import("../exec/types")).DbError(failure(o).message, failure(o).code))).toBe("سجّل دخولك أول");
      }
    });

    it("فشل الاتصال: رمز NETWORK ونص «تعذّر الاتصال» بلا مكدّس في التفاصيل", async () => {
      const o = await attempt(() => rawExecutor("http://127.0.0.1:9", signJwt({ role: "anon" }, JWT_SECRET ?? "")).select("part_types", { limit: 1 }));
      const err = failure(o);
      expect(err.code).toBe("NETWORK");
      expect(err.details).toBeNull();
      const rpc = await attempt(() => rawExecutor("http://127.0.0.1:9", signJwt({ role: "anon" }, JWT_SECRET ?? "")).rpc("public_setting", { p_key: "center" }));
      expect(failure(rpc).code).toBe("NETWORK");
    });
  });

  describe("دوال الموقع بلا جلسة", () => {
    it("resolve_price: عام ومخصص لجيل وبلا سعر", async () => {
      const general = value<Row>(same(await pair(ANON, (ex) => ex.rpc("resolve_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency" }))));
      expect(general.price).toBe(85000);
      const specific = value<Row>(
        same(await pair(ANON, (ex) => ex.rpc("resolve_price", { p_item_type: "part", p_item_ref: "alternator", p_grade: "agency", p_generation_id: "toyota-land-cruiser-j200" }))),
      );
      expect(specific.price).toBe(120000);
      same(await pair(ANON, (ex) => ex.rpc("resolve_price", { p_item_type: "part", p_item_ref: "battery", p_grade: "agency" })));
      const bad = same(await pair(ANON, (ex) => ex.rpc("resolve_price", { p_item_type: "bogus" as "part", p_item_ref: "x" })));
      expect(bad.ok).toBe(true);
    });

    it("public_setting وresolve_warranty وquote_shipping وpublic_slot_load وpart_hail_stock", async () => {
      const center = value<Row>(same(await pair(ANON, (ex) => ex.rpc("public_setting", { p_key: "center" }))));
      expect(center.unified_number).toBe("7050743280");
      expect(value(same(await pair(ANON, (ex) => ex.rpc("public_setting", { p_key: "vat" }))))).not.toBeUndefined();
      same(await pair(ANON, (ex) => ex.rpc("resolve_warranty", { p_part_key: "alternator", p_grade: "agency" })));

      const quote = value<Row>(
        same(
          await pair(ANON, (ex) =>
            ex.rpc("quote_shipping", { p_items: [{ item_type: "part", item_ref: "alternator", quantity: 1 }], p_city_id: "jazan", p_subtotal: 85000 }),
          ),
        ),
      );
      expect(quote).toBeTruthy();
      const quoteBad = same(await pair(ANON, (ex) => ex.rpc("quote_shipping", { p_items: [], p_city_id: "no-city", p_subtotal: 0 })));
      expect(typeof quoteBad.ok).toBe("boolean");

      const from = bookingDate();
      const load = value<Row[]>(same(await pair(ANON, (ex) => ex.rpc("public_slot_load", { p_from: from, p_to: from }))));
      expect(Array.isArray(load)).toBe(true);
      const range = failure(same(await pair(ANON, (ex) => ex.rpc("public_slot_load", { p_from: "2027-01-01", p_to: "2027-06-01" }))));
      expect(range.message).toBe("invalid_range");

      const stock = value<Record<string, boolean>>(same(await pair(ANON, (ex) => ex.rpc("part_hail_stock", { p_keys: [{ part: "alternator", grade: "agency" }, { part: "battery", grade: "agency" }] }))));
      expect(stock).toEqual({ "alternator|agency": true });
      const badKeys = failure(same(await pair(ANON, (ex) => ex.rpc("part_hail_stock", { p_keys: { alternator: 1 } }))));
      expect(badKeys.message).toBe("invalid_entry");
    });

    it("دالة محجوبة عن الزائر وأخرى غير موجودة", async () => {
      const denied = await pair(ANON, (ex) => ex.rpc("approve_request", { p_request: "00000000-0000-4000-8000-000000000000", p_payment_type: "full" }));
      same(denied);
      expect(failure(denied.rest).code).toBe("42501");
      const noSuch = await pair(ANON, (ex) => ex.rpc("public_setting", { p_key: "no_such_setting" as "center" }));
      same(noSuch);
    });
  });

  describe("مسار الطلب: عميل ثم موظف", () => {
    it("ensure_customer وsubmit_order (قطع وحجز) وتكرار المفتاح", async () => {
      const customer = value<Row>(same(await pair(CUSTOMER, (ex) => ex.rpc("ensure_customer", { p_name: "عميل المقارنة" }))));
      expect(customer.id).toBe(CUSTOMER.role === "authenticated" ? CUSTOMER.sub : "");
      same(await pair(OTHER, (ex) => ex.rpc("ensure_customer", { p_name: "عميل ثان" })));

      const keyA = newKey("part");
      const a = value<Row>(
        same(
          await pair(CUSTOMER, async (ex, st) => {
            const r = await ex.rpc("submit_order", { payload: partOrder(keyA) });
            st.reqA = r.id;
            st.totalA = String(r.total);
            return r;
          }),
        ),
      );
      expect(a.stage).toBe("requested");
      expect(a.total).toBe(85000);
      expect(a.code).toMatch(/^TD-\d{5,}$/);

      const again = value<Row>(same(await pair(CUSTOMER, (ex) => ex.rpc("submit_order", { payload: partOrder(keyA) }))));
      expect(again.id).toBe(a.id);

      // نفس المفتاح بحمولة مختلفة من العميل نفسه يرجع الطلب الأول (الإرسال المكرر)
      const resubmit = value<Row>(same(await pair(CUSTOMER, (ex) => ex.rpc("submit_order", { payload: partOrder(keyA, "battery") }))));
      expect(resubmit.id).toBe(a.id);
      const otherCustomer = failure(same(await pair(OTHER, (ex) => ex.rpc("submit_order", { payload: partOrder(keyA) }))));
      expect(otherCustomer.message).toBe("idempotency_conflict");

      const keyB = newKey("booking");
      const date = bookingDate();
      const b = value<Row>(
        same(
          await pair(CUSTOMER, async (ex, st) => {
            const r = await ex.rpc("submit_order", {
              payload: {
                idempotency_key: keyB,
                kind: "booking",
                service_key: "alignment",
                service_label: "ميزان أذرعة بالكمبيوتر",
                services: [
                  { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر" },
                  { service_slug: null, label: "أخرى" },
                ],
                problem_text: "صوت طقطقة من الأمام",
                slot_date: date,
                slot_time: "10:00",
                consent: CONSENT,
              },
            });
            st.reqB = r.id;
            return r;
          }),
        ),
      );
      expect(b.stage).toBe("requested");

      const noKey = failure(same(await pair(CUSTOMER, (ex) => ex.rpc("submit_order", { payload: { ...partOrder("x"), idempotency_key: "" } }))));
      expect(noKey.message).toBe("idempotency_key_required");
      const anonSubmit = same(await pair(ANON, (ex) => ex.rpc("submit_order", { payload: partOrder(newKey("anon")) })));
      expect(failure(anonSubmit).message).toBeTruthy();
    });

    it("العميل يقرأ طلباته فقط، وعميل آخر لا يلغي طلبه", async () => {
      const mine = value<Row[]>(same(await pair(CUSTOMER, (ex) => ex.select("requests", { order: [{ column: "created_at" }] }))));
      expect(mine).toHaveLength(2);
      expect(value<Row[]>(same(await pair(OTHER, (ex) => ex.select("requests"))))).toEqual([]);
      const cancel = failure(same(await pair(OTHER, (ex, st) => ex.rpc("customer_cancel", { p_request: st.reqA, p_reason: "تجربة" }))));
      expect(["not_found", "forbidden"]).toContain(cancel.message);
    });

    it("الموظف: اعتماد ثم رسالة مفتوحة ثم أرسلتها ثم تأكيد الدفع، ومرحلة متوقعة قديمة", async () => {
      const approved = value<Row>(same(await pair(SUPERVISOR, (ex, st) => ex.rpc("approve_request", { p_request: st.reqA, p_payment_type: "full", p_origin_id: "hail" }))));
      expect(approved.stage).toBe("confirmed");

      const notification = value<Row>(
        same(
          await pair(SUPERVISOR, async (ex, st) => {
            const n = await ex.rpc("mark_message_opened", { p_request: st.reqA, p_template_key: "payment_link", p_body: "رابط الدفع" });
            st.note = n.id;
            return n;
          }),
        ),
      );
      expect(notification.channel).toBe("wa_link");
      const sent = value<Row>(same(await pair(SUPERVISOR, (ex, st) => ex.rpc("mark_payment_link_sent", { p_request: st.reqA, p_notification: st.note }))));
      expect(sent.stage).toBe("confirmed");
      expect(sent.payment_link_sent_at).toMatch(ISO_TIME);

      const stale = failure(same(await pair(SUPERVISOR, (ex, st) => ex.rpc("transition_request", { p_request: st.reqA, p_expected: "requested", p_to: "cancelled", p_reason: "تجربة" }))));
      expect(stale.message).toBe("stage_mismatch");
      expect(stale.details).toBe("confirmed");

      const customerForbidden = failure(same(await pair(CUSTOMER, (ex, st) => ex.rpc("confirm_payment", { p_request: st.reqA, p_method: "cash", p_amount: 85000 }))));
      expect(customerForbidden.code).toBe("42501");
      const wrongAmount = failure(same(await pair(SUPERVISOR, (ex, st) => ex.rpc("confirm_payment", { p_request: st.reqA, p_method: "cash", p_amount: 0 }))));
      expect(wrongAmount.message).toBe("invalid_amount");
      const paid = value<Row>(same(await pair(SUPERVISOR, (ex, st) => ex.rpc("confirm_payment", { p_request: st.reqA, p_method: "cash", p_amount: Number(st.totalA) }))));
      expect(paid.payment_status).toBe("paid");
      expect(paid.stage).toBe("paid");

      const cancelPaid = failure(same(await pair(CUSTOMER, (ex, st) => ex.rpc("customer_cancel", { p_request: st.reqA }))));
      expect(cancelPaid.message).toBeTruthy();
      const cancelled = value<Row>(same(await pair(CUSTOMER, (ex, st) => ex.rpc("customer_cancel", { p_request: st.reqB, p_reason: "غيرت رأيي" }))));
      expect(cancelled.stage).toBe("cancelled");
    });

    it("تغيير الحجز من المرحلة النهائية والطلب غير الموجود", async () => {
      const missing = failure(
        same(await pair(SUPERVISOR, (ex) => ex.rpc("transition_request", { p_request: "00000000-0000-4000-8000-000000000000", p_expected: "requested", p_to: "cancelled" }))),
      );
      expect(missing.message).toBe("not_found");
      const final = failure(same(await pair(SUPERVISOR, (ex, st) => ex.rpc("transition_request", { p_request: st.reqB, p_expected: "cancelled", p_to: "requested" }))));
      expect(final.message).toBe("final");
    });

    it("إصدار فاتورتين في وقت واحد برقمين متتاليين", async () => {
      const paidOrders = async (side: Side) => {
        const ids: string[] = [];
        for (const ref of ["alternator", "headlamp"]) {
          const ex = side.exec(CUSTOMER);
          const req = await ex.rpc("submit_order", { payload: partOrder(newKey(`inv-${ref}-${side.label}`), ref) });
          const staff = side.exec(SUPERVISOR);
          await staff.rpc("approve_request", { p_request: req.id, p_payment_type: "full", p_origin_id: "hail" });
          await staff.rpc("confirm_payment", { p_request: req.id, p_method: "cash", p_amount: Number(req.total) });
          ids.push(req.id);
        }
        return ids;
      };
      const issue = (side: Side, ids: string[]) => Promise.all(ids.map((id) => side.exec(SUPERVISOR).rpc("issue_invoice", { p_request: id })));
      const restIds = await paidOrders(rest);
      const localIds = await paidOrders(local);
      const restIssued = await issue(rest, restIds);
      const localIssued = await issue(local, localIds);
      const sorted = (list: { number: unknown }[]) => list.map((i) => Number(i.number)).sort((x, y) => x - y);
      const restNumbers = sorted(restIssued);
      const localNumbers = sorted(localIssued);
      expect(restNumbers[1]).toBe(restNumbers[0] + 1);
      expect(localNumbers[1]).toBe(localNumbers[0] + 1);
      expect(restNumbers).toEqual(localNumbers);
      // نفس الطلب يرجع فاتورته نفسها (رقمها هو الذي صدر له)
      const again = await rest.exec(SUPERVISOR).rpc("issue_invoice", { p_request: restIds[0] });
      expect(Number(again.number)).toBe(Number(restIssued[0].number));
    });
  });

  describe("الأسعار والتكاليف", () => {
    it("المشرف بلا صلاحية الأسعار: set_price forbidden وقراءة price_costs صفر صفوف", async () => {
      const set = failure(
        same(await pair(SUPERVISOR, (ex) => ex.rpc("set_price", { p_item_type: "part", p_item_ref: "battery", p_grade: "agency", p_generation_id: null, p_values: { price: 50000 } }))),
      );
      expect(set.message).toBe("forbidden");
      expect(set.code).toBe("42501");
      expect(value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.select("price_costs"))))).toEqual([]);
      expect(value<number>(same(await pair(SUPERVISOR, (ex) => ex.count("price_costs"))))).toBe(0);
    });

    it("القائد aal2: set_price وset_cost وقراءة التكلفة، والقائد aal1 محجوب", async () => {
      const price = value<Row>(
        same(
          await pair(LEADER, async (ex, st) => {
            const r = await ex.rpc("set_price", { p_item_type: "part", p_item_ref: "battery", p_grade: "agency", p_generation_id: null, p_values: { price: 50000, warranty_months: 12, available: true } });
            st.priceId = r.id;
            return r;
          }),
        ),
      );
      expect(price.price).toBe(50000);
      const cost = value<Row>(same(await pair(LEADER, (ex, st) => ex.rpc("set_cost", { p_price_id: st.priceId, p_cost: 31000 }))));
      expect(cost.cost).toBe(31000);
      const costs = value<Row[]>(same(await pair(LEADER, (ex, st) => ex.select("price_costs", { filters: [eq("price_id", st.priceId)] }))));
      expect(costs).toHaveLength(1);
      expect(value<Row>(same(await pair(ANON, (ex) => ex.rpc("resolve_price", { p_item_type: "part", p_item_ref: "battery", p_grade: "agency" })))).price).toBe(50000);

      const aal1 = same(await pair(staffActor("leader", "aal1"), (ex) => ex.rpc("set_cost", { p_price_id: "00000000-0000-4000-8000-000000000000", p_cost: 1 })));
      expect(failure(aal1).code).toBe("42501");
      const invalid = failure(
        same(await pair(LEADER, (ex) => ex.rpc("set_price", { p_item_type: "part", p_item_ref: "battery", p_grade: "agency", p_generation_id: null, p_values: { price: -5 } }))),
      );
      expect(invalid.message).toBe("invalid_price");
    });
  });

  describe("كتابة جدول محتوى (edit_content)", () => {
    const row = (id: string, q = "سؤال") => ({ id, scopes: ["parts"], q, a: "جواب", sort: 1 });

    it("إدراج وتعديل وupsert وحذف بمن يملك الصلاحية", async () => {
      const inserted = value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.insert("faq", row("compat-1")))));
      expect(inserted).toHaveLength(1);
      expect(inserted[0].a).toBe("جواب");
      expect(value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.insert("faq", [row("compat-2"), row("compat-3")]))))).toHaveLength(2);

      const updated = value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.update("faq", { a: "جواب معدّل" }, [inList("id", ["compat-1", "compat-2"])]))));
      expect(updated).toHaveLength(2);
      expect(value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.update("faq", { a: "x" }, [eq("id", "no-such")]))))).toEqual([]);

      const upserted = value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.upsert("faq", [row("compat-1", "سؤال جديد"), row("compat-4")], "id"))));
      expect(upserted.map((r) => r.id).sort()).toEqual(["compat-1", "compat-4"]);
      expect(value<Row>(same(await pair(ANON, (ex) => ex.selectOne("faq", { filters: [eq("id", "compat-1")] })))).q).toBe("سؤال جديد");

      const dup = failure(same(await pair(SUPERVISOR, (ex) => ex.insert("faq", row("compat-1")))));
      expect(dup.code).toBe("23505");
      const nullCol = failure(same(await pair(SUPERVISOR, (ex) => ex.insert("faq", { id: "compat-5", a: "جواب" } as never))));
      expect(nullCol.code).toBe("23502");

      expect(value<number>(same(await pair(SUPERVISOR, (ex) => ex.delete("faq", [ilike("id", "compat-%")]))))).toBe(4);
      expect(value<number>(same(await pair(SUPERVISOR, (ex) => ex.delete("faq", [eq("id", "compat-1")]))))).toBe(0);
    });

    it("إدراج صفوف بأعمدة مختلفة: الغائب يأخذ القيمة الافتراضية لا null", async () => {
      const mixed = [{ id: "compat-m1", q: "س", a: "ج" }, { id: "compat-m2", q: "س", a: "ج", sort: 5, scopes: ["parts"] }];
      const out = value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.insert("faq", mixed as never))));
      expect(out.map((r) => [r.sort, r.scopes])).toEqual([[0, []], [5, ["parts"]]]);
      const up = value<Row[]>(same(await pair(SUPERVISOR, (ex) => ex.upsert("faq", [{ id: "compat-m1", q: "س2", a: "ج" }, { id: "compat-m3", q: "س3", a: "ج", sort: 2 }] as never, "id"))));
      expect(up.map((r) => [r.id, r.sort])).toEqual([["compat-m1", 0], ["compat-m3", 2]]);
      expect(value<number>(same(await pair(SUPERVISOR, (ex) => ex.delete("faq", [ilike("id", "compat-m%")]))))).toBe(3);
    });

    it("بلا الصلاحية (مشرف بلا edit_content، وزائر وعميل): ممنوع بالرمز نفسه", async () => {
      // supervisor2 يملك approve وconfirm_payment وcancel وship وreports فقط
      for (const actor of [SUPERVISOR2, ANON, CUSTOMER]) {
        const ins = same(await pair(actor, (ex) => ex.insert("faq", row("compat-denied"))));
        expect(failure(ins).code).toBe("42501");
        const upd = same(await pair(actor, (ex) => ex.update("faq", { a: "x" }, [eq("id", "no-such")])));
        // التعديل بلا صلاحية: خطأ صلاحية (الزائر) أو صفر صفوف (RLS)
        expect(upd.ok ? upd.value : failure(upd).code).toEqual(upd.ok ? [] : "42501");
        same(await pair(actor, (ex) => ex.delete("faq", [eq("id", "no-such")])));
      }
    });

    it("قيد مركّب: إدراج بصلاحية القائد، وupsert بأعمدة القيد وحدها يحتاج UPDATE (staff_permissions بلا منحه)", async () => {
      const target = LOCAL_STAFF.find((x) => x.username === "supervisor2")?.id ?? "";
      const added = value<Row[]>(same(await pair(LEADER, (ex) => ex.insert("staff_permissions", { staff_id: target, permission_key: "refund" }))));
      expect(added).toHaveLength(1);
      const dup = failure(same(await pair(LEADER, (ex) => ex.insert("staff_permissions", { staff_id: target, permission_key: "refund" }))));
      expect(dup.code).toBe("23505");
      // PostgREST يكتب do update دائماً، والمنفّذ المحلي يطابقه: الجدول لا يمنح authenticated صلاحية UPDATE
      const keysOnly = failure(same(await pair(LEADER, (ex) => ex.upsert("staff_permissions", [{ staff_id: target, permission_key: "refund" }], "staff_id,permission_key"))));
      expect(keysOnly.code).toBe("42501");
      const denied = failure(same(await pair(SUPERVISOR, (ex) => ex.insert("staff_permissions", { staff_id: target, permission_key: "ship" }))));
      expect(denied.code).toBe("42501");
      expect(value<number>(same(await pair(LEADER, (ex) => ex.delete("staff_permissions", [eq("staff_id", target), eq("permission_key", "refund")]))))).toBe(1);
    });

    it("upsert بقيد مركّب فيه أعمدة قابلة للتحديث (prices: القائد، بعمود غير قيدي)", async () => {
      const up = value<Row[]>(
        same(
          await pair(LEADER, (ex) =>
            ex.upsert("warranty_rules", [{ category_key: "electrical", grade_key: "agency", months: 9 }], "category_key,grade_key"),
          ),
        ),
      );
      expect(up).toHaveLength(1);
      expect(up[0].months).toBe(9);
    });

    it("الحذف والتعديل بلا مرشح يُرفضان قبل الإرسال في الجانبين", async () => {
      const upd = await pair(SUPERVISOR, (ex) => ex.update("faq", { a: "x" }, []));
      expect(failure(upd.rest).message).toBe("filters_required");
      expect(failure(upd.local).message).toBe("filters_required");
      const del = await pair(SUPERVISOR, (ex) => ex.delete("faq", []));
      expect(failure(del.rest).message).toBe("filters_required");
      expect(failure(del.local).message).toBe("filters_required");
    });
  });

  // الترحيل 20261222110000: تعابير نمطية برموز \uXXXX وفهرس على دالة ومشغّل، وكلها جُرّبت على PGlite وحده.
  // العنقود هنا بإعداد C.UTF-8 (مثل Supabase)، وفيه لا يرى صنفا [:space:] و[:cntrl:] غير ASCII.
  describe("ترحيل التحقق على Postgres الحقيقي", () => {
    const SERVICE: Actor = { role: "service_role" };

    it("مفتاح رقم العملية واحد على الجانبين، والمسافة غير المنكسرة والحروف التي لا تُرى تُحذف بأي إعداد لغة", async () => {
      const cases = [
        "ref-1",
        "  Ref -\u200b1\u200f ",
        "Ref\u00a0-\u202f7781\u3000",
        "\u2009Ref\u2028-\u00857781\ufe0f\u2066",
        "رقم ١٢٣٤",
        "۴۵۶",
        "\u00a0\u3000\u205f",
        "\u200b\u200d\ufeff",
        "ref_7781",
      ];
      for (const reference of cases) {
        const real = psqlDb.scalar(`select coalesce(public.payment_reference_key(${sqlLiteral(reference)}), '<null>')`);
        const mine = await localDb.query<{ k: string }>("select coalesce(public.payment_reference_key($1), '<null>') as k", [reference]);
        expect(real, JSON.stringify(reference)).toBe(mine[0].k);
      }
      expect(psqlDb.scalar(`select public.payment_reference_key(${sqlLiteral("Ref\u00a0-\u202f7781\u3000")})`)).toBe("REF-7781");
      expect(psqlDb.scalar(`select coalesce(public.payment_reference_key(${sqlLiteral("\u00a0\u3000\u205f")}), '<null>')`)).toBe("<null>");
      expect(psqlDb.scalar(`select public.payment_reference_clean(${sqlLiteral("\u00a0\u200bAB\u200d-9 77\ufeff\u3000 ")})`)).toBe("AB-9 77");
    });

    it("الفهرس على المفتاح المطبَّع والمشغّل موجودان، وصلاحيات الدوال الجديدة كما في الترحيل", () => {
      expect(psqlDb.scalar("select indexdef from pg_indexes where schemaname = 'public' and indexname = 'payments_reference_unique'")).toContain(
        "payment_reference_key(reference)",
      );
      expect(psqlDb.scalar("select count(*) from pg_trigger where tgname = 'payments_clean_reference' and not tgisinternal")).toBe("1");
      const grants: [string, string, "t" | "f"][] = [
        ["anon", "return_decide(uuid, text, text, text)", "f"],
        ["authenticated", "return_decide(uuid, text, text, text)", "t"],
        ["authenticated", "return_refund(uuid, integer, text, text, text)", "t"],
        ["authenticated", "_return_attention_done(uuid)", "f"],
        ["authenticated", "payment_reference_key(text)", "f"],
        ["authenticated", "staff_login_failed(text, text, text)", "f"],
        ["service_role", "staff_login_failed(text, text, text)", "t"],
        ["anon", "staff_login_status(text)", "f"],
      ];
      for (const [role, signature, want] of grants) {
        expect(psqlDb.scalar(`select has_function_privilege('${role}', 'public.${signature}', 'execute')`), `${role} ${signature}`).toBe(want);
      }
      expect(psqlDb.scalar("select has_table_privilege('authenticated', 'public.staff_login_locks', 'select')")).toBe("f");
    });

    it("قفل اسم بلا حساب بمفتاح الخادم عبر PostgREST: خمس محاولات ثم قفل، والمشرف لا ينادي الدالة", async () => {
      for (let i = 1; i <= 5; i++) {
        const out = same(await pair(SERVICE, (ex) => ex.rpc("staff_login_failed", { p_username: "ghost-compat" })));
        expect(Boolean(value<{ locked_until: string | null }>(out).locked_until), `المحاولة ${i}`).toBe(i === 5);
      }
      const status = same(await pair(SERVICE, (ex) => ex.rpc("staff_login_status", { p_username: "ghost-compat" })));
      expect(value<{ locked_until: string | null }>(status).locked_until).toBeTruthy();
      const denied = await pair(SUPERVISOR, (ex) => ex.rpc("staff_login_status", { p_username: "ghost-compat" }));
      expect(failure(denied.rest).code).toBe(failure(denied.local).code);
    });

    it("قرار الإرجاع عبر PostgREST: إرجاع غير موجود بالخطأ نفسه، ومشرف بلا الاسترداد يُرفض بالرمز نفسه", async () => {
      const missing = "00000000-0000-4000-8000-00000000dead";
      const decide = same(await pair(SUPERVISOR, (ex) => ex.rpc("return_decide", { p_return: missing, p_decision: "approved" })));
      expect(failure(decide).message).toBe("not_found");
      const refund = same(await pair(SUPERVISOR2, (ex) => ex.rpc("return_refund", { p_return: missing, p_amount: 1000 })));
      expect(failure(refund).message).toBe("forbidden");
      const anon = await pair(ANON, (ex) => ex.rpc("return_decide", { p_return: missing, p_decision: "approved" }));
      expect(failure(anon.rest).code).toBe(failure(anon.local).code);
    });
  });
});
