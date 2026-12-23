import "server-only";
/**
 * الدخول على القاعدة المحلية (PGlite): أرقام الاختبار بكودها الثابت للعميل، وكلمة المرور scrypt من
 * auth.passwords وتطبيق التحقق (TOTP بمكتبة otpauth) من auth.mfa_factors للموظفين، والجلسة كوكي
 * موقّع (src/lib/db/local/session-cookie.ts). جدولا الدخول بصلاحية المالك وحده، فلا يصلهما إلا هذا الملف.
 */
import { randomUUID } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import { localExecutorFor } from "../exec";
import type { Actor, Executor } from "../exec/types";
import { LOCAL_TEST_CODE, authPhone, isLocalTestPhone, localTestUserId } from "../local/fixtures";
import { localDb } from "../local/instance";
import { hashLocalPassword, verifyLocalPassword } from "../local/password";
import { clearLocalSession, writeLocalSession } from "../local/session-cookie";
import type { AuthenticatedActor, SessionTimes } from "./access";
import { TOTP_ISSUER, TOTP_LENGTH } from "./constants";
import type { PhoneAuthBackend } from "./customer-flow";
import type { StaffAuthBackend, TotpFactor } from "./staff-flow";

const TOTP_PERIOD = 30;

/** جلسة الموظف المحلية أقصر من جلسة العميل (30 يوماً): 12 ساعة، يوم عمل */
const STAFF_SESSION_SECONDS = 12 * 60 * 60;

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

async function executorFor(actor: Actor): Promise<Executor> {
  return localExecutorFor(actor);
}

/** يفتح جلسة جديدة (كوكي موقّع) ويعيدها. الموظف (بالبريد) بمدة أقصر */
async function openSession(fields: { sub: string; aal: "aal1" | "aal2"; phone?: string; email?: string; session_id?: string }): Promise<AuthenticatedActor> {
  const actor: AuthenticatedActor = {
    role: "authenticated",
    sub: fields.sub,
    aal: fields.aal,
    iat: nowSeconds(),
    session_id: fields.session_id ?? randomUUID(),
    ...(fields.phone ? { phone: fields.phone } : {}),
    ...(fields.email ? { email: fields.email } : {}),
  };
  await writeLocalSession(actor, fields.email ? { maxAgeSeconds: STAFF_SESSION_SECONDS } : {});
  return actor;
}

function timesOf(actor: AuthenticatedActor): SessionTimes {
  return { aal: actor.aal ?? "aal1", iat: actor.iat ?? null, authTime: null };
}

/* ───────────── العميل: أرقام الاختبار ───────────── */

export function localPhoneBackend(): PhoneAuthBackend {
  return {
    isTestNumber: isLocalTestPhone,
    async sendOtp(phone) {
      // لا يُرسل شيء: أرقام الاختبار وحدها بكودها الثابت
      return isLocalTestPhone(phone) ? { ok: true, channel: "test" } : { ok: false, reason: "test_numbers_only" };
    },
    async verifyOtp(phone, code) {
      const id = localTestUserId(phone);
      if (!id || code !== LOCAL_TEST_CODE) return { ok: false, reason: "wrong" };
      const db = await localDb();
      // الحساب موجود من بيانات الاختبار، والإدراج احتياط لو مُسح
      await db.query("insert into auth.users (id, phone) values ($1, $2) on conflict (id) do nothing", [id, authPhone(phone)]);
      return { ok: true, actor: await openSession({ sub: id, aal: "aal1", phone: authPhone(phone) }) };
    },
    executorFor,
    signOut: () => clearLocalSession(),
  };
}

/* ───────────── الموظفون: scrypt وTOTP ───────────── */

/** مقارنة بكلمة مرور وهمية حين لا يوجد الحساب، فلا يكشف الوقت وجود الاسم */
let dummyHash: Promise<string> | null = null;
function dummy(): Promise<string> {
  dummyHash ??= hashLocalPassword(randomUUID());
  return dummyHash;
}

interface FactorRow {
  id: string;
  status: "verified" | "unverified";
  secret: string;
}

function totpFor(secret: string, label = "staff"): TOTP {
  return new TOTP({ issuer: TOTP_ISSUER, label, algorithm: "SHA1", digits: TOTP_LENGTH, period: TOTP_PERIOD, secret: Secret.fromBase32(secret) });
}

export function localStaffBackend(): StaffAuthBackend {
  return {
    async signInWithPassword(email, password) {
      const db = await localDb();
      const rows = await db.query<{ id: string; email: string; password_hash: string }>(
        "select u.id, u.email, p.password_hash from auth.users u join auth.passwords p on p.user_id = u.id where lower(u.email) = lower($1)",
        [email],
      );
      const row = rows[0];
      const ok = await verifyLocalPassword(password, row?.password_hash ?? (await dummy()));
      if (!row || !ok) return null;
      const actor = await openSession({ sub: row.id, aal: "aal1", email: row.email });
      return { actor, times: timesOf(actor) };
    },

    async updatePassword(actor, password) {
      const db = await localDb();
      const rows = await db.query<{ password_hash: string }>("select password_hash from auth.passwords where user_id = $1", [actor.sub]);
      if (rows[0] && (await verifyLocalPassword(password, rows[0].password_hash))) return { ok: false, reason: "same" };
      await db.query(
        `insert into auth.passwords (user_id, password_hash) values ($1, $2)
         on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now()`,
        [actor.sub, await hashLocalPassword(password)],
      );
      return { ok: true };
    },

    signOut: () => clearLocalSession(),
    executorFor,
    serviceExecutor: async () => localExecutorFor({ role: "service_role" }),

    async totpFactors(actor): Promise<TotpFactor[]> {
      const db = await localDb();
      return db.query<TotpFactor>("select id, status from auth.mfa_factors where user_id = $1 and factor_type = 'totp' order by created_at", [actor.sub]);
    },

    async enrollTotp(actor, label) {
      const db = await localDb();
      await db.query("delete from auth.mfa_factors where user_id = $1 and status = 'unverified'", [actor.sub]);
      const secret = new Secret({ size: 20 }).base32;
      const rows = await db.query<{ id: string }>(
        "insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, secret) values ($1, 'تطبيق التحقق', 'totp', 'unverified', $2) returning id",
        [actor.sub, secret],
      );
      return { factorId: rows[0].id, secret, uri: totpFor(secret, label).toString() };
    },

    async verifyTotp(actor, factorId, code) {
      const db = await localDb();
      const rows = await db.query<FactorRow>("select id, status, secret from auth.mfa_factors where id = $1 and user_id = $2", [factorId, actor.sub]);
      const factor = rows[0];
      if (!factor) return null;
      // نافذة فترة قبل وبعد (30 ثانية) كما في Supabase، وكل تحدٍّ مستقل فلا يُمنع تكرار الكود داخل مدته
      const delta = totpFor(factor.secret).validate({ token: code, window: 1 });
      if (delta === null) return null;
      await db.query("update auth.mfa_factors set status = 'verified', last_challenged_at = now(), updated_at = now() where id = $1", [factor.id]);
      return openSession({ sub: actor.sub, aal: "aal2", email: actor.email, session_id: actor.session_id });
    },
  };
}
