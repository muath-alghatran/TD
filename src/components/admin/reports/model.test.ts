import { describe, expect, it } from "vitest";
import { DEFAULT_DEADLINE_SETTINGS } from "@/lib/domain/deadlines";
import {
  commitmentState,
  commitmentSummary,
  csvCell,
  funnel,
  groupDemand,
  lastTwelveMonths,
  ordersSummary,
  percentOf,
  resolveRange,
  reviewsSummary,
  salesSummary,
  sarCell,
  toCsv,
  unpricedParts,
  vatMeter,
  VAT_THRESHOLD_HALALAS,
  type ReportRequest,
} from "./model";

const NOW = new Date("2026-12-22T09:00:00Z");

function req(patch: Partial<ReportRequest> & { code: string }): ReportRequest {
  return {
    id: patch.code,
    kind: "part",
    stage: "requested",
    payment_status: "unpaid",
    submitted_at: "2026-12-20T07:00:00Z",
    approved_at: null,
    paid_at: null,
    delivered_at: null,
    cancelled_at: null,
    cancel_reason: null,
    paused_ms: 0,
    awaiting_since: null,
    total: null,
    amount: null,
    shipping_fee: null,
    fulfillment: null,
    city_id: null,
    origin_id: null,
    promise_days_max: null,
    ...patch,
  };
}

describe("الفترة", () => {
  it("الافتراضي آخر 30 يوماً بتوقيت الرياض", () => {
    const r = resolveRange({}, NOW);
    expect(r).toMatchObject({ key: "30d", from: "2026-11-23", to: "2026-12-22", days: 30 });
    expect(r.fromAt).toBe("2026-11-22T21:00:00.000Z");
    expect(r.toAt).toBe("2026-12-22T21:00:00.000Z");
  });
  it("الأسماء الجاهزة والفترة المخصصة", () => {
    expect(resolveRange({ range: "today" }, NOW)).toMatchObject({ from: "2026-12-22", to: "2026-12-22", days: 1 });
    expect(resolveRange({ range: "month" }, NOW).from).toBe("2026-12-01");
    expect(resolveRange({ from: "2026-12-01", to: "2026-12-10" }, NOW)).toMatchObject({ key: "custom", days: 10 });
    expect(resolveRange({ from: "2026-12-10", to: "2026-12-01" }, NOW).key).toBe("30d");
    expect(resolveRange({ from: "2026-02-31", to: "2026-03-01" }, NOW).key).toBe("30d");
  });
  it("الفترة الطويلة تُقصّ", () => {
    expect(resolveRange({ from: "2020-01-01", to: "2026-12-01" }, NOW).days).toBe(400);
  });
});

describe("الطلبات والمبيعات والتحويل", () => {
  const range = { from: "2026-12-19", to: "2026-12-22" };
  const list = [
    req({ code: "TD-1", kind: "booking", stage: "paid", submitted_at: "2026-12-20T07:00:00Z", approved_at: "2026-12-20T08:00:00Z", paid_at: "2026-12-20T09:00:00Z" }),
    req({ code: "TD-2", kind: "part", stage: "cancelled", submitted_at: "2026-12-21T07:00:00Z", cancelled_at: "2026-12-21T08:00:00Z" }),
    req({ code: "TD-3", kind: "part", stage: "confirmed", submitted_at: "2026-12-21T09:00:00Z", approved_at: "2026-12-21T10:00:00Z" }),
  ];
  it("العدّ حسب النوع والمرحلة واليوم", () => {
    const s = ordersSummary(list, range, { paid: "مدفوع", cancelled: "ملغي" }, ["paid", "cancelled"]);
    expect(s.total).toBe(3);
    expect(s.byKind.find((b) => b.key === "part")?.count).toBe(2);
    expect(s.byStage).toEqual([
      { key: "paid", label: "مدفوع", count: 1 },
      { key: "cancelled", label: "ملغي", count: 1 },
    ]);
    expect(s.perDay.map((d) => d.value)).toEqual([0, 1, 2, 0]);
    expect(s.cancelled).toBe(1);
  });
  it("المبيعات: الدفعات ناقص المستردات", () => {
    const s = salesSummary(
      [
        { request_id: "TD-1", kind: "payment", method: "cash", amount: 50_000, at: "2026-12-20T09:00:00Z" },
        { request_id: "TD-3", kind: "payment", method: "manual_link", amount: 30_000, at: "2026-12-21T09:00:00Z" },
        { request_id: "TD-1", kind: "refund", method: "cash", amount: 10_000, at: "2026-12-21T09:00:00Z" },
      ],
      new Map([["TD-1", "booking"], ["TD-3", "part"]]),
      range,
    );
    expect(s).toMatchObject({ gross: 80_000, refunds: 10_000, net: 70_000, payments: 2 });
    expect(s.byMethod.find((m) => m.key === "cash")?.net).toBe(40_000);
    expect(s.byKind.find((m) => m.key === "booking")?.net).toBe(40_000);
    expect(s.perDay.map((d) => d.value)).toEqual([0, 50_000, 20_000, 0]);
  });
  it("القمع", () => {
    const f = funnel(list);
    expect(f.map((s) => s.count)).toEqual([3, 2, 1]);
    expect(f[1].fromPrevious).toBeCloseTo(2 / 3);
    expect(f[2].fromPrevious).toBeCloseTo(1 / 2);
    expect(funnel([])[2].fromPrevious).toBeNull();
  });
});

describe("الالتزام بوعد الرد", () => {
  const settings = DEFAULT_DEADLINE_SETTINGS;
  it("رد في الوقت، ومتأخر، ومفتوح متجاوز، ومفتوح داخل الوعد، ومتوقف", () => {
    const sub = "2026-12-14T06:00:00Z"; // الأحد 9:00 بالرياض
    const met = commitmentState(req({ code: "A", submitted_at: sub, approved_at: "2026-12-14T08:00:00Z" }), NOW, settings);
    expect(met.state).toBe("met");
    const late = commitmentState(req({ code: "B", submitted_at: sub, approved_at: "2026-12-16T08:00:00Z" }), NOW, settings);
    expect(late.state).toBe("late");
    expect(late.lateMs).toBeGreaterThan(0);
    expect(commitmentState(req({ code: "C", submitted_at: sub }), NOW, settings).state).toBe("open_overdue");
    expect(commitmentState(req({ code: "D", submitted_at: "2026-12-22T05:00:00Z" }), NOW, settings).state).toBe("open");
    expect(commitmentState(req({ code: "E", submitted_at: sub, awaiting_since: "2026-12-14T07:00:00Z" }), NOW, settings).state).toBe("open");
  });
  it("الملخص ونسبته", () => {
    const sub = "2026-12-14T06:00:00Z";
    const s = commitmentSummary(
      [req({ code: "A", submitted_at: sub, approved_at: "2026-12-14T08:00:00Z" }), req({ code: "B", submitted_at: sub, approved_at: "2026-12-16T08:00:00Z" }), req({ code: "C", submitted_at: sub })],
      NOW,
      settings,
    );
    expect(s).toMatchObject({ met: 1, late: 1, openOverdue: 1, open: 0 });
    expect(s.rate).toBeCloseTo(1 / 3);
    expect(s.worst[0].hours).toBeGreaterThanOrEqual(s.worst[1].hours);
    expect(commitmentSummary([], NOW, settings).rate).toBeNull();
  });
});

describe("القطع بلا سعر والطلب المفقود والتقييمات", () => {
  it("القطعة × الجودة بلا سعر عام، ومنشورة فقط", () => {
    const groups = unpricedParts(
      [
        { key: "alt", name: "دينمو", system: "electrical", published: true },
        { key: "coil", name: "كويل", system: "electrical", published: true },
        { key: "hidden", name: "مخفية", system: "electrical", published: false },
        { key: "clutch", name: "كلتش", system: null, published: true },
      ],
      [{ key: "electrical", name: "الكهرباء" }, { key: "ac", name: "التكييف" }],
      [{ key: "agency", name: "وكالة" }, { key: "first", name: "درجة أولى" }],
      [
        { item_ref: "alt", grade: "agency", generation_id: null, price: 1000 },
        { item_ref: "alt", grade: "first", generation_id: null, price: null },
        { item_ref: "coil", grade: "agency", generation_id: "g1", price: 500 },
      ],
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].parts).toEqual([
      { part_key: "alt", name: "دينمو", grades: ["درجة أولى"] },
      { part_key: "coil", name: "كويل", grades: ["وكالة", "درجة أولى"] },
    ]);
  });
  it("تجميع الطلب المفقود بالتكرار", () => {
    const base = { oem_number: "", part_name: "", make: "", model: "", city_name: "", search_text: null, reason: "no_result", created_at: "2026-12-01T00:00:00Z" };
    const g = groupDemand([
      { ...base, part_name: "دينمو", city_name: "حائل" },
      { ...base, part_name: "دينمو", city_name: "الرياض", created_at: "2026-12-05T00:00:00Z" },
      { ...base, search_text: "سيارة غريبة" },
      { ...base, oem_number: "123", part_name: "سلف", reason: "unavailable" },
    ]);
    expect(g[0]).toMatchObject({ title: "دينمو", count: 2, cities: ["حائل", "الرياض"], latest: "2026-12-05T00:00:00Z" });
    expect(g.find((x) => x.isVehicle)?.title).toBe("سيارة غريبة");
    expect(g.find((x) => x.oem === "123")?.reasons).toEqual(["غير متوفرة"]);
  });
  it("التقييمات والمطابقة", () => {
    const s = reviewsSummary([
      { part_rating: 5, packing_rating: 4, delivery_rating: 3, matched: true, used_at: "x" },
      { part_rating: 3, packing_rating: null, delivery_rating: 5, matched: false, used_at: "x" },
      { part_rating: 1, packing_rating: 1, delivery_rating: 1, matched: null, used_at: null },
    ]);
    expect(s).toMatchObject({ count: 2, part: 4, packing: 4, delivery: 4, matchedYes: 1, matchedNo: 1 });
    expect(s.matchRate).toBe(0.5);
    expect(s.distribution).toEqual([0, 0, 1, 0, 1]);
    expect(reviewsSummary([]).part).toBeNull();
  });
});

describe("حد التسجيل في ضريبة القيمة المضافة", () => {
  it("آخر 12 شهراً شاملة الشهر الجاري", () => {
    const months = lastTwelveMonths(NOW);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2026-01");
    expect(months[11]).toBe("2026-12");
    expect(lastTwelveMonths("2026-02-10T00:00:00Z")[0]).toBe("2025-03");
  });
  it("المستويات عند 80% و100%", () => {
    const pay = (amount: number, at = "2026-12-01T00:00:00Z") => ({ kind: "payment" as const, amount, at });
    expect(vatMeter([pay(10_000_000)], NOW).level).toBe("ok");
    const alert = vatMeter([pay(30_000_000)], NOW);
    expect(alert.level).toBe("alert");
    expect(alert.ratio).toBeCloseTo(0.8);
    expect(vatMeter([pay(VAT_THRESHOLD_HALALAS)], NOW).level).toBe("over");
    // المسترد ينقص، وما قبل 12 شهراً لا يدخل
    const m = vatMeter([pay(40_000_000, "2025-11-30T00:00:00Z"), pay(20_000_000), { kind: "refund", amount: 5_000_000, at: "2026-12-02T00:00:00Z" }], NOW);
    expect(m.total).toBe(15_000_000);
    expect(m.remaining).toBe(VAT_THRESHOLD_HALALAS - 15_000_000);
  });
});

describe("التنسيق وCSV", () => {
  it("النسبة والمبلغ", () => {
    expect(percentOf(0.375)).toBe("37.5%");
    expect(percentOf(1)).toBe("100%");
    expect(percentOf(null)).toBe("—");
    expect(sarCell(12_550)).toBe("125.50");
    expect(sarCell(null)).toBe("");
  });
  it("CSV: BOM واقتباس ومنع الصيغ", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("-SUM(A1)")).toBe("'-SUM(A1)");
    // استرداد في تقرير المبيعات: رقم سالب لا نص
    expect(csvCell(sarCell(-12_050))).toBe("-120.50");
    expect(csvCell(null)).toBe("");
    expect(csvCell(12)).toBe("12");
    const csv = toCsv(["الرمز", "الإجمالي"], [["TD-00001", "10.00"], ["سطر\nجديد", "5.00"]]);
    expect(csv.startsWith("\uFEFFالرمز,الإجمالي\r\n")).toBe(true);
    expect(csv).toContain('"سطر\nجديد",5.00\r\n');
  });
});
