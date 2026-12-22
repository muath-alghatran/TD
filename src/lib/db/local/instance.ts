import "server-only";
/**
 * القاعدة المحلية: Postgres داخل العملية (PGlite) بشكل مشروع Supabase — للتطوير والاختبار، ولنسخة
 * Vercel بلا متغيرات Supabase («القاعدة غير مربوطة»). نسخة واحدة على globalThis تبقى عبر HMR، تقوم
 * مرة واحدة بالترتيب:
 *   1. ما يوفره Supabase نفسه (SUPABASE_BOOTSTRAP_SQL في src/lib/db/sql/harness.ts، منسوخاً في sql-bundle)
 *   2. جدولا الدخول المحليان (LOCAL_AUTH_SQL): كلمة المرور (scrypt) وعوامل التحقق (TOTP)، لأن Auth
 *      في Supabase يتولاهما هناك
 *   3. ترحيلات supabase/migrations بترتيبها، ثم supabase/seed.sql (من sql-bundle المولَّد)
 *   4. بيانات الاختبار المحلية (fixtures.ts)
 * كل نداء بدور ومطالبات (as) معاملة واحدة: set local role ثم request.jwt.claims، كما يفعل PostgREST.
 */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { LOCAL_DB_FORBIDDEN_MESSAGE, localDbForbidden } from "../driver";
import type { Actor } from "../exec/types";

// PGlite ونص الترحيلات والبذرة وبيانات الاختبار تُحمَّل عند أول إقلاع فقط (import ديناميكي)، فلا يحملها
// خادم مربوط بـ Supabase.

/**
 * جدولا الدخول المحليان في مخطط auth (لا صلاحية لـ anon ولا authenticated عليهما، فلا يصلهما إلا
 * كود الخادم بصلاحية المالك):
 *   - auth.passwords: كلمة مرور الموظف مشفرة scrypt (hashLocalPassword في password.ts).
 *   - auth.mfa_factors: عوامل تطبيق التحقق بشكل جدول Supabase نفسه (السر base32، والحالة).
 */
export const LOCAL_AUTH_SQL = /* sql */ `
create table auth.passwords (
  user_id uuid primary key references auth.users (id) on delete cascade,
  password_hash text not null check (password_hash like 'scrypt$%'),
  updated_at timestamptz not null default now()
);

create table auth.mfa_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  friendly_name text,
  factor_type text not null default 'totp' check (factor_type = 'totp'),
  status text not null default 'unverified' check (status in ('unverified', 'verified')),
  secret text not null check (secret ~ '^[A-Z2-7]+=*$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_challenged_at timestamptz
);
create index mfa_factors_user on auth.mfa_factors (user_id);

revoke all on auth.passwords, auth.mfa_factors from public, anon, authenticated;
`;

export interface LocalQuery {
  <T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface LocalDb {
  readonly pg: PGlite;
  /** استعلام واحد بصلاحية مالك القاعدة (لكود الخادم الموثوق فقط: الإقلاع، والدخول المحلي) */
  query: LocalQuery;
  /** أوامر متعددة بصلاحية المالك */
  exec(sql: string): Promise<void>;
  /** معاملة واحدة بدور المنفّذ ومطالباته — تُلغى كلها إن رمت */
  as<T>(actor: Actor, fn: (q: LocalQuery, tx: Transaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface BootOptions {
  /** بيانات الاختبار المحلية — الافتراضي نعم */
  fixtures?: boolean;
}

/** مطالبات JWT بشكل Supabase — نفس claimsFor في src/lib/db/sql/harness.ts */
export function localClaims(actor: Actor, nowSeconds: number = Math.floor(Date.now() / 1000)): Record<string, unknown> {
  if (actor.role === "anon" || actor.role === "service_role") return { role: actor.role, iat: nowSeconds, exp: nowSeconds + 3600 };
  const iat = actor.iat ?? nowSeconds;
  return {
    sub: actor.sub,
    role: "authenticated",
    aud: "authenticated",
    aal: actor.aal ?? "aal1",
    amr: [{ method: actor.aal === "aal2" ? "totp" : "password", timestamp: iat }],
    iat,
    exp: iat + 3600,
    session_id: actor.session_id ?? null,
    phone: actor.phone ?? "",
    email: actor.email ?? "",
    is_anonymous: false,
  };
}

/** اسم الدور من قائمة ثابتة — فلا يدخل نص من خارج الكود في set local role */
const ROLE_SQL: Readonly<Record<Actor["role"], string>> = {
  anon: "set local role anon",
  authenticated: "set local role authenticated",
  service_role: "set local role service_role",
};

function wrapQuery(target: PGlite | Transaction): LocalQuery {
  return async <T,>(sql: string, params?: unknown[]) => (await target.query<T>(sql, params)).rows;
}

export function wrapLocalDb(pg: PGlite): LocalDb {
  return {
    pg,
    query: wrapQuery(pg),
    exec: async (sql) => {
      await pg.exec(sql);
    },
    as: (actor, fn) =>
      pg.transaction(async (tx) => {
        const role = ROLE_SQL[actor.role];
        if (!role) throw new Error(`دور غير معروف: ${String((actor as { role: unknown }).role)}`);
        await tx.exec(role);
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(localClaims(actor))]);
        return fn(wrapQuery(tx), tx);
      }),
    close: () => pg.close(),
  };
}

async function step(pg: PGlite, label: string, sql: string): Promise<void> {
  try {
    await pg.exec(sql);
  } catch (error) {
    throw new Error(`القاعدة المحلية: ${label} فشل: ${(error as Error).message}`, { cause: error });
  }
}

/**
 * PGlite يعدّ نفسه في متصفح إن وجد window على globalThis (اختبارات تقلّد window وlocalStorage)، فيُخفى
 * أثناء الإنشاء في Node ويُعاد بعده.
 */
async function createPglite(): Promise<PGlite> {
  const { PGlite } = await import("@electric-sql/pglite");
  const g = globalThis as { window?: unknown };
  const inNode = typeof process !== "undefined" && Boolean(process.versions?.node);
  const stub = inNode && "window" in g ? g.window : undefined;
  if (stub !== undefined) delete g.window;
  try {
    return await PGlite.create();
  } finally {
    if (stub !== undefined) g.window = stub;
  }
}

/** نسخة جديدة مستقلة (للاختبارات)، والموقع يستعمل localDb() */
export async function bootLocalDb(options: BootOptions = {}): Promise<LocalDb> {
  const [{ BOOTSTRAP_SQL, MIGRATIONS, SEED_SQL }, pg] = await Promise.all([import("./sql-bundle"), createPglite()]);
  await step(pg, "الإقلاع", BOOTSTRAP_SQL);
  await step(pg, "جدولا الدخول المحليان", LOCAL_AUTH_SQL);
  for (const migration of MIGRATIONS) await step(pg, `الترحيل ${migration.name}`, migration.sql);
  if (SEED_SQL) await step(pg, "البذرة", SEED_SQL);
  const db = wrapLocalDb(pg);
  if (options.fixtures !== false) {
    const { applyLocalFixtures } = await import("./fixtures");
    await applyLocalFixtures(db);
  }
  return db;
}

const GLOBAL_KEY = Symbol.for("trustdrive.localDb");
type GlobalWithDb = typeof globalThis & { [GLOBAL_KEY]?: Promise<LocalDb> };

/** النسخة المشتركة: تقوم مرة واحدة في العملية وتبقى عبر HMR */
export function localDb(): Promise<LocalDb> {
  // حسابات الاختبار وبيانات الذاكرة لا تقوم في إنتاج Vercel أبداً (البناء يفشل قبل هذا في next.config.ts)
  if (localDbForbidden()) return Promise.reject(new Error(LOCAL_DB_FORBIDDEN_MESSAGE));
  const g = globalThis as GlobalWithDb;
  if (!g[GLOBAL_KEY]) {
    const started = Date.now();
    g[GLOBAL_KEY] = bootLocalDb().then(
      (db) => {
        if (process.env.NODE_ENV !== "test") console.info(`القاعدة المحلية جاهزة (PGlite) في ${Date.now() - started} مللي ثانية`);
        return db;
      },
      (error) => {
        delete g[GLOBAL_KEY];
        throw error;
      },
    );
  }
  return g[GLOBAL_KEY];
}

/** يغلق النسخة المشتركة ويمسحها، فالنداء التالي يقيم قاعدة جديدة — للاختبارات */
export async function resetLocalDb(): Promise<void> {
  const g = globalThis as GlobalWithDb;
  const current = g[GLOBAL_KEY];
  delete g[GLOBAL_KEY];
  if (current) await (await current.catch(() => null))?.close();
}
