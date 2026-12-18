/**
 * قاعدة Postgres داخل العملية (PGlite) بشكل مشروع Supabase: مخطط auth مقلّد (auth.users و
 * auth.sessions والدوال auth.uid() وauth.jwt() وauth.role())، والأدوار anon وauthenticated
 * وservice_role بصلاحيات Supabase الافتراضية، ومخطط storage أدنى، ونشر supabase_realtime. ثم كل
 * ترحيلات supabase/migrations بترتيب أسمائها، ثم supabase/seed.sql.
 *
 * الصلاحيات الافتراضية مقلّدة كما في Supabase (كل جدول جديد في public مفتوح لـ anon وauthenticated
 * ما لم يُسحب)، فاختبارات RLS تختبر أسوأ حالة: السياسة والسحب الصريح هما ما يمنع، لا غياب المنح.
 *
 * للاختبارات وسكربتات scripts/db فقط، ولا يستورده كود الموقع.
 */
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
export const MIGRATIONS_DIR = `${REPO_ROOT}supabase/migrations/`;
export const SEED_FILE = `${REPO_ROOT}supabase/seed.sql`;

/** ما يسبق الترحيلات: ما يوفره Supabase نفسه في كل مشروع */
export const SUPABASE_BOOTSTRAP_SQL = /* sql */ `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  phone text unique,
  raw_app_meta_data jsonb not null default '{}',
  raw_user_meta_data jsonb not null default '{}',
  banned_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  factor_id uuid,
  aal text,
  not_after timestamptz,
  refreshed_at timestamp,
  user_agent text,
  ip inet,
  tag text
);

-- نفس تعريفات Supabase: المطالبات من request.jwt.claims (أو الإعدادات القديمة claim.*)
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create function auth.role() returns text language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

grant execute on function auth.jwt(), auth.uid(), auth.role() to anon, authenticated, service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key,
  name text not null unique,
  owner uuid,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;

create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1 : greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
$$;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;

create publication supabase_realtime;
`;

export type Aal = "aal1" | "aal2";

/** من ينفّذ الاستعلام: زائر، أو مستخدم بجلسة (عميل أو موظف)، أو المفتاح السري، أو مالك القاعدة */
export type Actor =
  | { role: "anon" }
  | {
      role: "authenticated";
      sub: string;
      aal?: Aal;
      /** وقت إصدار الجلسة بالثواني (iat) — الافتراضي الآن */
      iat?: number;
      /** وقت الدخول الأصلي بالثواني (طابع amr) — الافتراضي iat؛ يختلف عنه في الرمز المجدَّد */
      auth_time?: number;
      phone?: string;
      email?: string;
      session_id?: string;
    }
  | { role: "service_role" }
  | { role: "postgres" };

export interface Query {
  <T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface TestDb {
  db: PGlite;
  /** أوامر متعددة بصلاحية مالك القاعدة */
  exec(sql: string): Promise<void>;
  /** استعلام واحد بصلاحية مالك القاعدة */
  query: Query;
  /** معاملة واحدة بدور ومطالبات JWT محددة (set local role وrequest.jwt.claims) — تُلغى إن رمت */
  as<T>(actor: Actor, fn: (q: Query, tx: Transaction) => Promise<T>): Promise<T>;
  /** اختصار: استعلام واحد بدور محدد */
  run<T = Record<string, unknown>>(actor: Actor, sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

export function migrationFiles(dir: string = MIGRATIONS_DIR): string[] {
  return readdirSync(dir)
    .filter((f) => /^\d{14}_[a-z0-9_]+\.sql$/.test(f))
    .sort();
}

export function claimsFor(actor: Actor, nowSeconds: number = Math.floor(Date.now() / 1000)): Record<string, unknown> | null {
  if (actor.role === "postgres") return null;
  if (actor.role === "anon") return { role: "anon", iat: nowSeconds, exp: nowSeconds + 3600 };
  if (actor.role === "service_role") return { role: "service_role", iat: nowSeconds, exp: nowSeconds + 3600 };
  const iat = actor.iat ?? nowSeconds;
  return {
    sub: actor.sub,
    role: "authenticated",
    aud: "authenticated",
    aal: actor.aal ?? "aal1",
    amr: [{ method: actor.aal === "aal2" ? "totp" : "password", timestamp: actor.auth_time ?? iat }],
    iat,
    exp: iat + 3600,
    session_id: actor.session_id ?? null,
    phone: actor.phone ?? "",
    email: actor.email ?? "",
    is_anonymous: false,
  };
}

function wrapQuery(target: PGlite | Transaction): Query {
  return async <T,>(sql: string, params?: unknown[]) => {
    const res = await target.query<T>(sql, params);
    return res.rows;
  };
}

export interface CreateTestDbOptions {
  /** تطبيق supabase/seed.sql بعد الترحيلات — الافتراضي نعم */
  seed?: boolean;
  /** مجلد الترحيلات — للاختبار */
  migrationsDir?: string;
  /**
   * الصلاحيات الافتراضية للجداول والدوال الجديدة قبل الترحيلات:
   * - legacy (الافتراضي): كل جديد في public مفتوح للأدوار الثلاثة، كما في مشاريع Supabase القديمة.
   * - strict: بلا منح تلقائي للأدوار الثلاثة، كما في المشاريع الجديدة منذ 30 مايو 2026 (إعداد
   *   «Automatically expose new tables» مطفأ).
   * - strict_no_public: مثل strict، ومعه سحب تنفيذ الدوال الجديدة من PUBLIC.
   * الترحيلات تمنح وتسحب صراحةً، فالنتيجة واحدة في الأوضاع الثلاثة (src/lib/db/sql/grants.test.ts).
   */
  defaults?: "legacy" | "strict" | "strict_no_public";
}

const DEFAULT_PRIVILEGES_SQL = /^alter default privileges in schema public grant all on (tables|functions|sequences) to anon, authenticated, service_role;\n/gm;

/** نص الإقلاع حسب وضع الصلاحيات الافتراضية */
export function bootstrapSql(defaults: CreateTestDbOptions["defaults"] = "legacy"): string {
  if (defaults === "legacy") return SUPABASE_BOOTSTRAP_SQL;
  const stripped = SUPABASE_BOOTSTRAP_SQL.replace(DEFAULT_PRIVILEGES_SQL, "");
  if (stripped === SUPABASE_BOOTSTRAP_SQL) throw new Error("سطور الصلاحيات الافتراضية لم توجد في نص الإقلاع");
  return defaults === "strict_no_public"
    ? `${stripped}\nalter default privileges in schema public revoke execute on functions from public;\n`
    : stripped;
}

/** قاعدة جديدة فارغة، ثم ما يوفره Supabase، ثم الترحيلات بترتيبها، ثم البذرة */
export async function createTestDb(options: CreateTestDbOptions = {}): Promise<TestDb> {
  const db = await PGlite.create();
  await db.exec(bootstrapSql(options.defaults));
  const dir = options.migrationsDir ?? MIGRATIONS_DIR;
  for (const file of migrationFiles(dir)) {
    try {
      await db.exec(readFileSync(`${dir}${file}`, "utf8"));
    } catch (error) {
      throw new Error(`الترحيل ${file} فشل: ${(error as Error).message}`, { cause: error });
    }
  }
  if (options.seed !== false && existsSync(SEED_FILE)) {
    try {
      await db.exec(readFileSync(SEED_FILE, "utf8"));
    } catch (error) {
      throw new Error(`البذرة فشلت: ${(error as Error).message}`, { cause: error });
    }
  }
  return wrapDb(db);
}

export function wrapDb(db: PGlite): TestDb {
  const query = wrapQuery(db);
  const as = async <T,>(actor: Actor, fn: (q: Query, tx: Transaction) => Promise<T>): Promise<T> =>
    db.transaction(async (tx) => {
      const claims = claimsFor(actor);
      if (actor.role !== "postgres") {
        // أسماء الأدوار من قائمة ثابتة، فلا حقن هنا
        await tx.exec(`set local role ${actor.role}`);
      }
      await tx.query("select set_config('request.jwt.claims', $1, true)", [claims ? JSON.stringify(claims) : ""]);
      return fn(wrapQuery(tx), tx);
    });
  return {
    db,
    exec: async (sql) => {
      await db.exec(sql);
    },
    query,
    as,
    run: (actor, sql, params) => as(actor, (q) => q(sql, params)),
    close: () => db.close(),
  };
}

/** حساب في auth.users — يعيد معرّفه */
export async function createAuthUser(t: TestDb, fields: { id?: string; email?: string; phone?: string } = {}): Promise<string> {
  const rows = await t.query<{ id: string }>(
    "insert into auth.users (id, email, phone) values (coalesce($1::uuid, gen_random_uuid()), $2, $3) returning id",
    [fields.id ?? null, fields.email ?? null, fields.phone ?? null],
  );
  return rows[0].id;
}

/** عميل بجواله (05xxxxxxxx): حساب auth ثم صف customers عبر ensure_customer بجلسته */
export async function createCustomer(t: TestDb, phone: string, name = "عميل تجربة"): Promise<{ id: string; actor: Actor }> {
  const international = `966${phone.slice(1)}`;
  const id = await createAuthUser(t, { phone: international });
  const actor: Actor = { role: "authenticated", sub: id, phone: international };
  await t.run(actor, "select public.ensure_customer($1)", [name]);
  return { id, actor };
}

/** موظف بدوره وصلاحياته — يُنشأ بصلاحية مالك القاعدة كما يفعل سكربت القائد بالمفتاح السري */
export async function createStaff(
  t: TestDb,
  username: string,
  role: "leader" | "supervisor" | "agent",
  permissions: string[] = [],
  opts: { mfaRequired?: boolean } = {},
): Promise<{ id: string; actor: Actor; actorAal1: Actor }> {
  const id = await createAuthUser(t, { email: `${username}@staff.trustdrive.invalid` });
  await t.query(
    `insert into public.staff (id, username, display_name, role, active, must_change_password, mfa_required)
     values ($1, $2, $3, $4, true, false, $5)`,
    [id, username, username, role, role === "leader" ? true : (opts.mfaRequired ?? false)],
  );
  for (const key of permissions) {
    await t.query("insert into public.staff_permissions (staff_id, permission_key) values ($1, $2)", [id, key]);
  }
  return {
    id,
    actor: { role: "authenticated", sub: id, aal: "aal2", email: `${username}@staff.trustdrive.invalid` },
    actorAal1: { role: "authenticated", sub: id, aal: "aal1", email: `${username}@staff.trustdrive.invalid` },
  };
}
