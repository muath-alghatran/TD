/**
 * صفحة Excel على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار): التصدير، ثم تعديل 10 صفوف في
 * الملف بمساعد يقرأ ويكتب بنفس src/lib/xlsx، ثم المعاينة والاعتماد وسجل التغييرات بمعرّف الدفعة ومصدر excel.
 * وغير القائد (مشرف، قائد بلا تطبيق التحقق، عميل، زائر) يُرفض قبل القاعدة فلا يتغير شيء.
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
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { readXlsx, writeXlsx, type XlsxCell } from "@/lib/xlsx";
import { PRICE_HEADERS } from "@/lib/xlsx/prices";
import { applyPricesImportAction, exportPricesAction, previewPricesImportAction } from "./excel";

const LEADER = localLeaderActor();
const LEADER_AAL1: Actor = { ...(LEADER as Extract<Actor, { role: "authenticated" }>), aal: "aal1" };
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[8])!, phone: authPhone(LOCAL_TEST_PHONES[8]) };
const ANON: Actor = { role: "anon" };

function as(actor: Actor): void {
  session.actor = actor;
}

async function exportRows(): Promise<XlsxCell[][]> {
  const out = await exportPricesAction();
  if (!out.ok) throw new Error(out.error);
  expect(out.filename).toMatch(/^trust-drive-prices-\d{4}-\d{2}-\d{2}\.xlsx$/);
  return readXlsx(new Uint8Array(Buffer.from(out.base64, "base64"))).sheets[0].rows.map((r) => [...r]);
}

/** مساعد e2e نفسه: يعدّل الصفوف ثم يكتب ملفاً جديداً ويقرؤه كما يقرؤه المتصفح */
function reroundtrip(rows: XlsxCell[][]): XlsxCell[][] {
  return readXlsx(writeXlsx([{ name: "الأسعار", rows }])).sheets[0].rows.map((r) => [...r]);
}

const COL = Object.fromEntries(PRICE_HEADERS.map((h, i) => [h, i])) as Record<(typeof PRICE_HEADERS)[number], number>;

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

describe("غير القائد يُرفض", () => {
  for (const [name, actor, code] of [
    ["مشرف", SUPERVISOR, "leader_only"],
    ["قائد بلا تطبيق التحقق", LEADER_AAL1, "forbidden"],
    ["عميل", CUSTOMER, "not_authenticated"],
    ["زائر", ANON, "not_authenticated"],
  ] as const) {
    it(`${name}: التصدير والمعاينة والاعتماد مرفوضة`, async () => {
      as(actor);
      const rows = [[...PRICE_HEADERS], ["قطعة", "alternator", "", "وكالة", "", 1, "", ""]];
      for (const result of [await exportPricesAction(), await previewPricesImportAction({ rows }), await applyPricesImportAction({ rows, fingerprint: "a".repeat(40) })]) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.code).toBe(code);
          expect(result.error).toBe(DB_ERROR_TEXT[code]);
        }
      }
      expect(revalidated.calls).toEqual([]);
    });
  }

  it("نداء بجسم غير صالح يرجع رسالة تحقق قبل أي قراءة", async () => {
    as(LEADER);
    const result = await previewPricesImportAction({ rows: [] });
    expect(result).toMatchObject({ ok: false, code: "invalid_entry" });
  });
});

describe("القائد: تصدير، تعديل 10 صفوف، معاينة، اعتماد، سجل", () => {
  it("المسار كله", async () => {
    as(LEADER);
    const rows = await exportRows();
    expect(rows[0]).toEqual([...PRICE_HEADERS]);
    const body = rows.slice(1);
    // التصدير يحمل سعر الدينمو العام وتخصيص J200 من بيانات الاختبار
    const alt = body.find((r) => r[COL["المرجع"]] === "alternator" && r[COL["الجودة"]] === "وكالة" && !r[COL["الجيل"]]);
    expect(alt?.[COL["السعر (ريال)"]]).toBe(850);
    expect(body.some((r) => r[COL["الجيل"]] === "toyota-land-cruiser-j200" && r[COL["السعر (ريال)"]] === 1200)).toBe(true);

    // ملف بلا تعديل = لا فروقات
    const same = await previewPricesImportAction({ rows: reroundtrip(rows) });
    expect(same.ok && same.preview.counts).toMatchObject({ changed: 0, errors: 0 });

    // تعديل 10 صفوف: أول 10 صفوف قطع بلا جيل
    const edited = rows.map((r) => [...r]);
    const targets = edited.map((r, i) => ({ r, i })).filter(({ r, i }) => i > 0 && r[COL["نوع البند"]] === "قطعة" && !r[COL["الجيل"]]).slice(0, 10);
    expect(targets).toHaveLength(10);
    targets.forEach(({ r }, n) => {
      r[COL["السعر (ريال)"]] = 1000 + n + 0.5;
      r[COL["الضمان (أشهر)"]] = 6;
    });
    const file = reroundtrip(edited);

    const preview = await previewPricesImportAction({ rows: file });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.preview.errors).toEqual([]);
    expect(preview.preview.counts.changed).toBe(10);
    expect(preview.preview.diff).toHaveLength(10);
    expect(preview.preview.diff[0].changes.find((c) => c.field === "price")?.new).toBe(100050);
    expect(revalidated.calls).toEqual([]);

    // بصمة قديمة تُرفض
    const stale = await applyPricesImportAction({ rows: file, fingerprint: "0".repeat(40) });
    expect(stale).toMatchObject({ ok: false, code: "stale_preview" });

    const done = await applyPricesImportAction({ rows: file, fingerprint: preview.preview.fingerprint });
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.rows).toBe(10);
    expect(done.changes).toBeGreaterThanOrEqual(10);
    expect(revalidated.calls).toEqual([["prices"]]);

    const db = await localDb();
    const history = await db.query<{ source: string; batch_id: string; field: string; item_ref: string }>(
      "select source, batch_id, field, item_ref from public.price_history where batch_id = $1",
      [done.batch_id],
    );
    expect(history).toHaveLength(done.changes);
    expect(new Set(history.map((h) => h.source))).toEqual(new Set(["excel"]));
    expect(history.filter((h) => h.field === "price")).toHaveLength(10);

    // إعادة رفع نفس الملف: لا فروقات، والاعتماد يرفض «ما فيه تغييرات»
    const again = await previewPricesImportAction({ rows: file });
    expect(again.ok && again.preview.counts.changed).toBe(0);
    if (again.ok) expect(await applyPricesImportAction({ rows: file, fingerprint: again.preview.fingerprint })).toMatchObject({ ok: false, code: "no_changes" });
  });

  it("ملف فيه خطأ يُرفض اعتماده كله ولا يتغير شيء", async () => {
    as(LEADER);
    const rows = await exportRows();
    const bad = rows.map((r) => [...r]);
    bad[1][COL["السعر (ريال)"]] = 777;
    bad.push(["قطعة", "no-such-part", "", "وكالة", "", 5, "", ""]);
    bad.push(["قطعة", "alternator", "", "وكالة", "", -3, "", ""]);
    const file = reroundtrip(bad);
    const preview = await previewPricesImportAction({ rows: file });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.preview.errors.map((e) => e.row)).toEqual([bad.length - 1 + 0, bad.length]);
    const applied = await applyPricesImportAction({ rows: file, fingerprint: preview.preview.fingerprint });
    expect(applied).toMatchObject({ ok: false, code: "invalid_entry" });
    const db = await localDb();
    const count = await db.query<{ n: number }>("select count(*)::int as n from public.price_history where source = 'excel' and new_value = '77700'::jsonb");
    expect(count[0].n).toBe(0);
  });
});
