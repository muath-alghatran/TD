import "server-only";
/**
 * جلسة القاعدة المحلية: كوكي httpOnly موقّع HMAC-SHA256 فيه مطالبات Actor (sub وaal وiat وsession_id
 * والجوال أو البريد) ومعها exp. السر LOCAL_SESSION_SECRET، وبدونه سر تطوير ثابت محلياً، وسر عشوائي لكل
 * عملية على Vercel (القاعدة هناك في ذاكرة كل نسخة أصلاً). لا يُقبل ولا يُكتب حين المشغّل supabase:
 * الجلسة هناك جلسة Supabase.
 *
 * القراءة في أي مكوّن خادم، والكتابة والمسح في Server Action أو Route Handler فقط (قيد Next).
 */
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { dbDriver, onVercel } from "../driver";
import type { Aal, Actor } from "../exec/types";

export const LOCAL_SESSION_COOKIE = "td_local_session";

/** مدة الجلسة الافتراضية: 30 يوماً للعميل، والدخول يمرر مدة أقصر للموظف */
export const LOCAL_SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export type AuthenticatedActor = Extract<Actor, { role: "authenticated" }>;

export interface LocalSessionClaims {
  sub: string;
  aal: Aal;
  /** وقت إصدار الجلسة بالثواني */
  iat: number;
  /** انتهاؤها بالثواني */
  exp: number;
  session_id?: string;
  phone?: string;
  email?: string;
}

const DEV_SECRET = "trustdrive-local-dev-session-secret (local PGlite only)";
const SECRET_KEY = Symbol.for("trustdrive.localSessionSecret");
type GlobalWithSecret = typeof globalThis & { [SECRET_KEY]?: string };

/** سر التوقيع: المتغير، أو سر تطوير ثابت محلياً، أو سر عشوائي لكل عملية على Vercel */
export function localSessionSecret(env: Readonly<Record<string, string | undefined>> = process.env): string {
  const configured = env.LOCAL_SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!onVercel(env)) return DEV_SECRET;
  const g = globalThis as GlobalWithSecret;
  g[SECRET_KEY] ??= randomBytes(32).toString("base64url");
  return g[SECRET_KEY];
}

function mac(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

export function signLocalSession(claims: LocalSessionClaims, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  return `${payload}.${mac(payload, secret).toString("base64url")}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** المطالبات إن كان التوقيع صحيحاً والجلسة سارية، وإلا null */
export function verifyLocalSession(token: string | undefined | null, secret: string, nowSeconds: number = Math.floor(Date.now() / 1000)): LocalSessionClaims | null {
  if (!token || token.length > 4096) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const payload = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), "base64url");
  const expected = mac(payload, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let claims: Partial<LocalSessionClaims>;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<LocalSessionClaims>;
  } catch {
    return null;
  }
  if (typeof claims.sub !== "string" || !UUID.test(claims.sub)) return null;
  if (claims.aal !== "aal1" && claims.aal !== "aal2") return null;
  if (typeof claims.iat !== "number" || typeof claims.exp !== "number" || claims.exp <= nowSeconds) return null;
  return {
    sub: claims.sub,
    aal: claims.aal,
    iat: claims.iat,
    exp: claims.exp,
    ...(typeof claims.session_id === "string" ? { session_id: claims.session_id } : {}),
    ...(typeof claims.phone === "string" ? { phone: claims.phone } : {}),
    ...(typeof claims.email === "string" ? { email: claims.email } : {}),
  };
}

export function actorFromClaims(claims: LocalSessionClaims): AuthenticatedActor {
  return {
    role: "authenticated",
    sub: claims.sub,
    aal: claims.aal,
    iat: claims.iat,
    ...(claims.session_id ? { session_id: claims.session_id } : {}),
    ...(claims.phone ? { phone: claims.phone } : {}),
    ...(claims.email ? { email: claims.email } : {}),
  };
}

/** جلسة الطلب الحالي في القاعدة المحلية، أو زائر. خارج طلب (اختبار أو سكربت) زائر أيضاً */
export async function readLocalActor(): Promise<Actor> {
  if (dbDriver() !== "local") return { role: "anon" };
  let token: string | undefined;
  try {
    token = (await cookies()).get(LOCAL_SESSION_COOKIE)?.value;
  } catch (error) {
    unstable_rethrow(error);
    return { role: "anon" };
  }
  const claims = verifyLocalSession(token, localSessionSecret());
  return claims ? actorFromClaims(claims) : { role: "anon" };
}

/** يكتب الجلسة (Server Action أو Route Handler). iat الافتراضي الآن، وsession_id معرّف عشوائي إن غاب */
export async function writeLocalSession(actor: AuthenticatedActor, options: { maxAgeSeconds?: number } = {}): Promise<LocalSessionClaims> {
  if (dbDriver() !== "local") throw new Error("الجلسة المحلية للقاعدة المحلية فقط، والمشغّل الآن supabase");
  const now = Math.floor(Date.now() / 1000);
  const maxAge = options.maxAgeSeconds ?? LOCAL_SESSION_MAX_AGE;
  const claims: LocalSessionClaims = {
    sub: actor.sub,
    aal: actor.aal ?? "aal1",
    iat: actor.iat ?? now,
    exp: now + maxAge,
    session_id: actor.session_id ?? randomUUID(),
    ...(actor.phone ? { phone: actor.phone } : {}),
    ...(actor.email ? { email: actor.email } : {}),
  };
  (await cookies()).set(LOCAL_SESSION_COOKIE, signLocalSession(claims, localSessionSecret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: onVercel(),
    path: "/",
    maxAge,
  });
  return claims;
}

export async function clearLocalSession(): Promise<void> {
  (await cookies()).delete(LOCAL_SESSION_COOKIE);
}
