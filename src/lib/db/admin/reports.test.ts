/**
 * قراءات التقارير والإعدادات على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار): كل قراءة تعمل
 * بجلسة القائد وبجلسة المشرف، وتكلفة الشحن للقائد وحده، والقطع بلا سعر من الكتالوج المنشور، وإعدادات
 * القائد بقيمها الأولى، وحفظ مجموعة إعدادات يظهر في القراءة التالية.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveRange } from "@/components/admin/reports/model";
import { localExecutorFor } from "@/lib/db/exec";
import type { Actor } from "@/lib/db/exec/types";
import { LOCAL_STAFF, localLeaderActor, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { loadDemandReport, loadOrdersReport, loadReviewsReport, loadShippingReport, loadUnpriced, loadVatMeter } from "./reports";
import { loadSettingsData, loadSettingValues, writeSettings } from "./settings";

const LEADER = localLeaderActor();
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };
const range = resolveRange({ range: "90d" }, new Date());

beforeAll(async () => {
  await localDb();
}, 120_000);
afterAll(async () => {
  await resetLocalDb();
});

describe("التقارير", () => {
  it("تقرير الطلبات والمبيعات بجلسة القائد والمشرف", async () => {
    for (const actor of [LEADER, SUPERVISOR]) {
      const data = await loadOrdersReport(localExecutorFor(actor), range);
      expect(data.orders.byKind).toHaveLength(5);
      expect(data.orders.perDay).toHaveLength(range.days);
      expect(data.funnel.map((s) => s.key)).toEqual(["submitted", "approved", "paid"]);
      expect(data.sales.net).toBe(data.sales.gross - data.sales.refunds);
      expect(data.truncated).toBe(false);
    }
  });

  it("القطع بلا سعر: كل ما في الكتالوج المنشور بلا سعر عام", async () => {
    const { groups, total } = await loadUnpriced(localExecutorFor(SUPERVISOR));
    expect(total).toBeGreaterThan(0);
    expect(groups.every((g) => g.parts.every((p) => p.grades.length > 0))).toBe(true);
  });

  it("الطلب المفقود والتقييمات والمقياس الضريبي", async () => {
    const db = localExecutorFor(SUPERVISOR);
    expect((await loadDemandReport(db, range)).groups).toBeInstanceOf(Array);
    expect((await loadReviewsReport(db, range)).summary.count).toBeGreaterThanOrEqual(0);
    const { meter } = await loadVatMeter(db);
    expect(meter.months).toHaveLength(12);
    expect(meter.threshold).toBe(37_500_000);
  });

  it("الشحن: التكلفة للقائد وحده", async () => {
    const leader = await loadShippingReport(localExecutorFor(LEADER), range, { leader: true });
    const supervisor = await loadShippingReport(localExecutorFor(SUPERVISOR), range, { leader: false });
    expect(leader.summary.fees.cost).not.toBeNull();
    expect(supervisor.summary.fees.cost).toBeNull();
    expect(supervisor.withCosts).toBe(false);
  });
});

describe("الإعدادات", () => {
  it("القائد يقرأ القيم الأولى وأنواع القطع والمدن", async () => {
    const data = await loadSettingsData(localExecutorFor(LEADER));
    expect(data.values.reply_window_hours).toBe(12);
    expect(data.values.deposit_percent).toBeNull();
    expect(data.values.center.invoice_address).toBeNull();
    expect(data.partTypes.length).toBeGreaterThan(0);
    expect(data.cities.length).toBeGreaterThan(0);
  });

  it("الحفظ يظهر في القراءة التالية، وJSON null يبقى null", async () => {
    const db = localExecutorFor(LEADER);
    expect(await writeSettings(db, [{ key: "return_days", value: 10 }, { key: "free_shipping_threshold", value: null }])).toEqual(expect.arrayContaining(["return_days"]));
    const { values, updatedAt } = await loadSettingValues(db, ["return_days", "free_shipping_threshold"]);
    expect(values.return_days).toBe(10);
    expect(values.free_shipping_threshold).toBeNull();
    expect(updatedAt.return_days).toBeTruthy();
  });
});
