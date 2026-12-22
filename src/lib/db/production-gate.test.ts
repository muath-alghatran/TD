/**
 * بوابة بناء الإنتاج في next.config.ts: القاعدة المحلية لا تُنشر في إنتاج Vercel، والمفتاح السري شرط لأن
 * الدخول والنماذج العامة تعمل به من الخادم وحده (القرار 360). خارج الإنتاج لا شرط.
 */
import { describe, expect, it } from "vitest";
import { assertProductionDatabase } from "../../../next.config";

const SUPABASE = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" };
const env = (values: Record<string, string>): NodeJS.ProcessEnv => values as NodeJS.ProcessEnv;

describe("بوابة بناء الإنتاج", () => {
  it("خارج إنتاج Vercel لا شرط: محلياً وفي المعاينة بلا Supabase وبلا المفتاح السري", () => {
    expect(() => assertProductionDatabase(env({}))).not.toThrow();
    expect(() => assertProductionDatabase(env({ VERCEL: "1", VERCEL_ENV: "preview" }))).not.toThrow();
    expect(() => assertProductionDatabase(env({ VERCEL: "1", VERCEL_ENV: "preview", ...SUPABASE }))).not.toThrow();
  });

  it("الإنتاج بلا Supabase، أو بالقاعدة المحلية صراحةً، يفشل بناؤه", () => {
    expect(() => assertProductionDatabase(env({ VERCEL_ENV: "production" }))).toThrow(/القاعدة المحلية/);
    expect(() => assertProductionDatabase(env({ VERCEL_ENV: "production", DB_DRIVER: "local", ...SUPABASE, SUPABASE_SECRET_KEY: "k" }))).toThrow(/القاعدة المحلية/);
    expect(() => assertProductionDatabase(env({ VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: SUPABASE.NEXT_PUBLIC_SUPABASE_URL }))).toThrow(/القاعدة المحلية/);
  });

  it("الإنتاج المربوط بلا المفتاح السري يفشل بناؤه برسالة تسمّي المتغير", () => {
    expect(() => assertProductionDatabase(env({ VERCEL_ENV: "production", ...SUPABASE }))).toThrow(/SUPABASE_SECRET_KEY ناقص/);
    expect(() => assertProductionDatabase(env({ VERCEL_ENV: "production", ...SUPABASE, SUPABASE_SECRET_KEY: "   " }))).toThrow(/SUPABASE_SECRET_KEY ناقص/);
    expect(() => assertProductionDatabase(env({ VERCEL_ENV: "production", DB_DRIVER: "supabase", ...SUPABASE }))).toThrow(/SUPABASE_SECRET_KEY ناقص/);
  });

  it("DB_DRIVER=supabase صراحةً لا يعفي من الرابط والمفتاح العام: ناقص أحدهما يفشل البناء ولو وُجد المفتاح السري", () => {
    const forced = { VERCEL_ENV: "production", DB_DRIVER: "supabase", SUPABASE_SECRET_KEY: "sb_secret_x" };
    expect(() => assertProductionDatabase(env(forced))).toThrow(/NEXT_PUBLIC_SUPABASE_URL أو NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ناقص/);
    expect(() => assertProductionDatabase(env({ ...forced, NEXT_PUBLIC_SUPABASE_URL: SUPABASE.NEXT_PUBLIC_SUPABASE_URL }))).toThrow(/ناقص/);
    expect(() => assertProductionDatabase(env({ ...forced, ...SUPABASE, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "  " }))).toThrow(/ناقص/);
    expect(() => assertProductionDatabase(env({ ...forced, ...SUPABASE }))).not.toThrow();
  });

  it("الإنتاج المربوط بمتغيراته الثلاثة يُبنى", () => {
    expect(() => assertProductionDatabase(env({ VERCEL_ENV: "production", ...SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x" }))).not.toThrow();
  });
});
