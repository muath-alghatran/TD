/**
 * الجلسة المحلية الموقّعة: التوقيع والتحقق والانتهاء والعبث، والسر، والقراءة والكتابة بكوكيز مقلّدة، ورفضها
 * حين المشغّل supabase.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, { value: string; options?: Record<string, unknown> }>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options?: Record<string, unknown>) => jar.set(name, { value, options }),
    delete: (name: string) => jar.delete(name),
  }),
}));

const SUB = "00000000-0000-4000-8000-00000000a001";

beforeEach(() => {
  jar.clear();
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("التوقيع والتحقق", () => {
  it("ذهاب وإياب بالمطالبات، والعبث والسر الآخر والانتهاء والمعرّف الغريب ← null", async () => {
    const { signLocalSession, verifyLocalSession } = await import("./session-cookie");
    const claims = { sub: SUB, aal: "aal2" as const, iat: 1_800_000_000, exp: 1_800_003_600, session_id: "s", email: "leader@staff.trustdrive.invalid" };
    const token = signLocalSession(claims, "secret-a");
    expect(verifyLocalSession(token, "secret-a", 1_800_000_100)).toEqual(claims);
    expect(verifyLocalSession(token, "secret-b", 1_800_000_100)).toBeNull();
    expect(verifyLocalSession(token, "secret-a", 1_800_003_600)).toBeNull();
    const [payload, mac] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...claims, aal: "aal2", sub: "00000000-0000-4000-8000-00000000a002" })).toString("base64url");
    expect(verifyLocalSession(`${forged}.${mac}`, "secret-a", 1_800_000_100)).toBeNull();
    expect(verifyLocalSession(`${payload}.${mac}x`, "secret-a", 1_800_000_100)).toBeNull();
    expect(verifyLocalSession(signLocalSession({ ...claims, sub: "not-a-uuid" }, "secret-a"), "secret-a", 1_800_000_100)).toBeNull();
    expect(verifyLocalSession(undefined, "secret-a")).toBeNull();
    expect(verifyLocalSession("garbage", "secret-a")).toBeNull();
  });

  it("السر: المتغير، أو سر تطوير ثابت محلياً، أو سر عشوائي ثابت داخل العملية على Vercel", async () => {
    const { localSessionSecret } = await import("./session-cookie");
    expect(localSessionSecret({ LOCAL_SESSION_SECRET: "mine" })).toBe("mine");
    const dev = localSessionSecret({});
    expect(dev).toBe(localSessionSecret({}));
    const vercel = localSessionSecret({ VERCEL: "1" });
    expect(vercel).not.toBe(dev);
    expect(localSessionSecret({ VERCEL: "1" })).toBe(vercel);
  });
});

describe("القراءة والكتابة", () => {
  it("writeLocalSession يكتب كوكي httpOnly، وreadLocalActor يرجع المطالبات نفسها", async () => {
    vi.stubEnv("DB_DRIVER", "local");
    const { LOCAL_SESSION_COOKIE, clearLocalSession, readLocalActor, writeLocalSession } = await import("./session-cookie");
    expect(await readLocalActor()).toEqual({ role: "anon" });
    const claims = await writeLocalSession({ role: "authenticated", sub: SUB, aal: "aal2", email: "leader@staff.trustdrive.invalid" }, { maxAgeSeconds: 3600 });
    expect(jar.get(LOCAL_SESSION_COOKIE)?.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 3600 });
    expect(claims.session_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await readLocalActor()).toEqual({
      role: "authenticated",
      sub: SUB,
      aal: "aal2",
      iat: claims.iat,
      session_id: claims.session_id,
      email: "leader@staff.trustdrive.invalid",
    });
    await clearLocalSession();
    expect(await readLocalActor()).toEqual({ role: "anon" });
  });

  it("لا يُقبل ولا يُكتب حين المشغّل supabase", async () => {
    vi.stubEnv("DB_DRIVER", "local");
    const local = await import("./session-cookie");
    await local.writeLocalSession({ role: "authenticated", sub: SUB });
    vi.stubEnv("DB_DRIVER", "supabase");
    expect(await local.readLocalActor()).toEqual({ role: "anon" });
    await expect(local.writeLocalSession({ role: "authenticated", sub: SUB })).rejects.toThrow(/supabase/);
  });
});
