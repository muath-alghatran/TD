/**
 * تحديث الموقع بعد تعديل اللوحة: revalidateTag بالوسوم المعروفة فقط، والنداء لمشروع الموقع بالسر، ومسار
 * /api/revalidate بمقارنة ثابتة الزمن.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({ revalidateTag: (...args: unknown[]) => revalidateTag(...args) }));

beforeEach(() => {
  revalidateTag.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("فحص طلب /api/revalidate", () => {
  it("بلا سر في البيئة معطّل، والسر الخطأ 401، والوسم المجهول 400، والصحيح يمر", async () => {
    const { checkRevalidateRequest } = await import("./revalidate");
    const body = { tags: ["prices", "content"] };
    expect(checkRevalidateRequest({ authorization: "Bearer x", body, secret: undefined })).toMatchObject({ ok: false, status: 404 });
    expect(checkRevalidateRequest({ authorization: "Bearer wrong", body, secret: "right" })).toMatchObject({ ok: false, status: 401 });
    expect(checkRevalidateRequest({ authorization: "right", body, secret: "right" })).toMatchObject({ ok: false, status: 401 });
    expect(checkRevalidateRequest({ authorization: null, body, secret: "right" })).toMatchObject({ ok: false, status: 401 });
    expect(checkRevalidateRequest({ authorization: "Bearer right", body: { tags: ["prices", "evil"] }, secret: "right" })).toMatchObject({ ok: false, status: 400 });
    expect(checkRevalidateRequest({ authorization: "Bearer right", body: {}, secret: "right" })).toMatchObject({ ok: false, status: 400 });
    expect(checkRevalidateRequest({ authorization: "Bearer right", body: { tags: ["prices", "prices", "content"] }, secret: "right" })).toEqual({
      ok: true,
      tags: ["prices", "content"],
    });
  });

  it("المقارنة بالطول والمحتوى", async () => {
    const { secretMatches } = await import("./revalidate");
    expect(secretMatches("abc", "abc")).toBe(true);
    expect(secretMatches("abc", "abcd")).toBe(false);
    expect(secretMatches("", "abc")).toBe(false);
  });

  it("المسار يحدّث الوسوم بـ max ويرد بها", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "s3cret");
    const { POST } = await import("@/app/api/revalidate/route");
    const ok = await POST(
      new Request("http://site.test/api/revalidate", { method: "POST", headers: { authorization: "Bearer s3cret" }, body: JSON.stringify({ tags: ["faq", "content"] }) }),
    );
    expect(ok.status).toBe(400);
    const res = await POST(
      new Request("http://site.test/api/revalidate", { method: "POST", headers: { authorization: "Bearer s3cret" }, body: JSON.stringify({ tags: ["content", "settings"] }) }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ revalidated: true, tags: ["content", "settings"] });
    expect(revalidateTag.mock.calls).toEqual([
      ["content", "max"],
      ["settings", "max"],
    ]);
    const denied = await POST(new Request("http://site.test/api/revalidate", { method: "POST", body: "not json" }));
    expect(denied.status).toBe(401);
  });
});

describe("revalidateContent", () => {
  it("محلياً بلا رابط: revalidateTag فقط، والوسوم المجهولة تُتجاهل", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { revalidateContent } = await import("./revalidate");
    expect(await revalidateContent(["prices", "nope" as "prices", "prices"])).toEqual({ tags: ["prices"], remote: "skipped" });
    expect(revalidateTag.mock.calls).toEqual([["prices", "max"]]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("بالرابط والسر: POST لمشروع الموقع بالوسوم، وفشله لا يرمي", async () => {
    vi.stubEnv("SITE_REVALIDATE_URL", "https://site.test/api/revalidate");
    vi.stubEnv("REVALIDATE_SECRET", "s3cret");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { revalidateContent } = await import("./revalidate");
    expect(await revalidateContent(["content"])).toEqual({ tags: ["content"], remote: "sent" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://site.test/api/revalidate");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer s3cret");
    expect(JSON.parse(String(init.body))).toEqual({ tags: ["content"] });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect(await revalidateContent(["content"])).toEqual({ tags: ["content"], remote: "failed" });
  });
});
