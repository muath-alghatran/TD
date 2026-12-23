/**
 * الكتالوج من الخادم (برومت v3.0 §5.6): Server Actions على القاعدة المحلية (PGlite بنفس الترحيلات وRLS)
 * بجلسة مشرف له edit_catalog (supervisor)، ومشرف بلا الكتالوج (supervisor2)، وعميل، وزائر. تعديل المرادف يصل
 * القاعدة ويسجَّل نسخة ويُحدّث وسم المحتوى، والاسترجاع يعيد القديم، وغير المصرّح يُرفض قبل القاعدة.
 * كوكي الجلسة المحلية لا يُقرأ خارج طلب، فيُستبدل بمنفّذ يختاره الاختبار.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/lib/db/exec/types";

const session = vi.hoisted(() => ({ actor: { role: "anon" } as unknown }));
const revalidated = vi.hoisted(() => ({ calls: [] as string[][] }));

vi.mock("@/lib/db/local/session-cookie", () => ({
  readLocalActor: async () => session.actor,
  writeLocalSession: async (actor: unknown) => actor,
  clearLocalSession: async () => {},
}));
vi.mock("@/lib/db/revalidate", () => ({
  revalidateContent: async (tags: readonly string[]) => {
    revalidated.calls.push([...tags]);
    return { tags: [...tags], remote: "skipped" };
  },
}));

import { DB_ERROR_TEXT } from "@/lib/db/errors";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { deleteCatalogAction, restoreCatalogVersionAction, saveCatalogAction } from "./catalog";

const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };
const NO_CATALOG: Actor = { role: "authenticated", sub: LOCAL_STAFF[2].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[2].username) };
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[8])!, phone: authPhone(LOCAL_TEST_PHONES[8]) };
const ANON: Actor = { role: "anon" };

function as(actor: Actor): void {
  session.actor = actor;
}

async function synonyms(key: string): Promise<string[]> {
  const db = await localDb();
  return (await db.query<{ synonyms: string[] }>("select synonyms from public.part_types where key = $1", [key]))[0].synonyms;
}

/** قيم نوع القطعة كاملة كما يرسلها النموذج، وبمرادفات جديدة */
async function typeValues(key: string, patch: Record<string, unknown> = {}) {
  const db = await localDb();
  const r = (await db.query<Record<string, unknown>>("select * from public.part_types where key = $1", [key]))[0];
  return {
    name: r.name,
    category_key: r.category_key,
    system: r.system,
    synonyms: r.synonyms,
    common: r.common,
    zone_id: r.zone_id,
    near_zone_id: r.near_zone_id,
    glyph: r.glyph,
    image_url: r.image_url,
    published: r.published,
    scope_note: r.scope_note,
    sort: r.sort,
    ...patch,
  };
}

beforeAll(async () => {
  await localDb();
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

beforeEach(() => {
  revalidated.calls.length = 0;
  as(ANON);
});

describe("الصلاحية من الخادم", () => {
  const cases: [string, Actor, string][] = [
    ["مشرف بلا الكتالوج", NO_CATALOG, "forbidden"],
    ["عميل", CUSTOMER, "not_authenticated"],
    ["زائر", ANON, "not_authenticated"],
  ];
  for (const [name, actor, code] of cases) {
    it(`${name}: الحفظ والحذف والاسترجاع تُرفض ولا يتغير شيء`, async () => {
      const before = await synonyms("alternator");
      as(actor);
      const values = await typeValues("alternator", { synonyms: ["مرفوض"] });
      const results = await Promise.all([
        saveCatalogAction({ resource: "types", mode: "update", key: "alternator", values }),
        deleteCatalogAction({ resource: "aliases", key: "عفشة" }),
        restoreCatalogVersionAction({ version: 1 }),
      ]);
      for (const r of results) {
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.code).toBe(code);
          expect(r.error).toBe(DB_ERROR_TEXT[code as keyof typeof DB_ERROR_TEXT]);
        }
      }
      expect(await synonyms("alternator")).toEqual(before);
      expect(revalidated.calls).toEqual([]);
    });
  }
});

describe("مشرف الكتالوج", () => {
  it("تعديل مرادفات قطعة: يُحفظ، ويُحدّث وسم المحتوى، ويرجع معرّف نسخة، والاسترجاع يعيد القديم", async () => {
    const before = await synonyms("alternator");
    as(SUPERVISOR);
    const values = await typeValues("alternator", { synonyms: [...before, "مرادف اختبار"] });
    const saved = await saveCatalogAction({ resource: "types", mode: "update", key: "alternator", values });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(await synonyms("alternator")).toContain("مرادف اختبار");
    expect(saved.saved.version).toBeGreaterThan(0);
    expect(revalidated.calls.at(-1)).toContain("content");

    const restored = await restoreCatalogVersionAction({ version: saved.saved.version });
    expect(restored.ok).toBe(true);
    expect(await synonyms("alternator")).toEqual(before);
    expect(revalidated.calls).toHaveLength(2);
  });

  it("قطعة حدّية لا تُنشر: يُرفض في التحقق قبل القاعدة", async () => {
    as(SUPERVISOR);
    const values = await typeValues("alternator", { published: true, scope_note: "borderline" });
    const res = await saveCatalogAction({ resource: "types", mode: "update", key: "alternator", values });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("invalid_entry");
      expect(res.field).toBe("published");
    }
    expect(revalidated.calls).toEqual([]);
  });

  it("إضافة كلمة بحث مخفية ثم حذفها، والحذف يُسترجع بنسخته", async () => {
    as(SUPERVISOR);
    const created = await saveCatalogAction({
      resource: "aliases",
      mode: "create",
      key: null,
      values: { term: "كلمة اختبار", target_kind: "category", target: "electrical", label: "", hint: "", hidden: true, sort: 500 },
    });
    expect(created.ok).toBe(true);
    const db = await localDb();
    expect((await db.query<{ hidden: boolean; label: string | null }>("select hidden, label from public.search_aliases where term = 'كلمة اختبار'"))[0]).toEqual({ hidden: true, label: null });

    const removed = await deleteCatalogAction({ resource: "aliases", key: "كلمة اختبار" });
    expect(removed.ok).toBe(true);
    expect(await db.query("select 1 from public.search_aliases where term = 'كلمة اختبار'")).toHaveLength(0);
    if (!removed.ok || removed.version == null) throw new Error("توقعنا نسخة الحذف");
    expect((await restoreCatalogVersionAction({ version: removed.version })).ok).toBe(true);
    expect(await db.query("select 1 from public.search_aliases where term = 'كلمة اختبار'")).toHaveLength(1);
  });

  it("وجهة كلمة بحث غير موجودة تُرفض، وحذف صف مرتبط (فئة فيها قطع) يرجع نصاً عربياً", async () => {
    as(SUPERVISOR);
    const bad = await saveCatalogAction({
      resource: "aliases",
      mode: "create",
      key: null,
      values: { term: "كلمة ثانية", target_kind: "system", target: "nope", label: "", hint: "", hidden: false, sort: 501 },
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.field).toBe("target");

    const linked = await deleteCatalogAction({ resource: "categories", key: "electrical" });
    expect(linked.ok).toBe(false);
    if (!linked.ok) expect(linked.error).toBe("مرتبط ببيانات ثانية ولا يُحذف أو يتغير");
  });

  it("مورد غير موجود أو لا يقبل الإضافة (الأنظمة)", async () => {
    as(SUPERVISOR);
    expect((await saveCatalogAction({ resource: "nope", mode: "create", key: null, values: {} })).ok).toBe(false);
    expect((await saveCatalogAction({ resource: "systems", mode: "create", key: null, values: {} })).ok).toBe(false);
    expect((await deleteCatalogAction({ resource: "zones", key: "z1" })).ok).toBe(false);
  });
});
