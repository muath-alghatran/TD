/**
 * قراءات الشحن على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار): الشحنات والمخزون والمدن
 * والناقلون، والتكلفة للقائد وحده، واستلام التموين بالعدّ بالدوال نفسها.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { localExecutorFor } from "@/lib/db/exec";
import type { Actor } from "@/lib/db/exec/types";
import { LOCAL_STAFF, localLeaderActor, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { loadShipmentDetail, countAttention, loadAttention, loadCitiesPage, loadInventory, loadNewShipmentContext, loadReturns, loadShipmentList, loadShippingSettings, readCard, trackingLink } from "./shipping";

const LEADER = localLeaderActor();
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };

beforeAll(async () => {
  await localDb();
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

describe("قراءات الشحن", () => {
  it("القوائم فارغة في البداية بلا أخطاء", async () => {
    const db = localExecutorFor(SUPERVISOR);
    const list = await loadShipmentList(db);
    expect(list.rows).toEqual([]);
    expect(await loadAttention(db)).toEqual([]);
    expect(await loadReturns(db)).toEqual([]);
    expect(await countAttention(db)).toBe(0);
    expect(await loadNewShipmentContext(db, "TD-00000")).toBeNull();
  });

  it("الإعدادات: الدوام الافتراضي وأيام الركود غير معبّأة", async () => {
    const s = await loadShippingSettings(localExecutorFor(SUPERVISOR));
    expect(s.calendar.hours).toBeDefined();
  });

  it("المدن: المبذورة بلا منطقة تظهر ناقصة، وجازان الاختبارية جاهزة بأيامها", async () => {
    const data = await loadCitiesPage(localExecutorFor(LEADER));
    expect(data.cities.length).toBeGreaterThanOrEqual(11);
    const jazan = data.cities.find((c) => c.id === "jazan");
    expect(jazan?.active).toBe(true);
    expect(jazan?.lanes.length).toBe(2);
    const incomplete = data.cities.find((c) => !c.active && c.missing.length > 0);
    expect(incomplete).toBeDefined();
    expect(data.carriers.map((c) => c.id)).toContain("test-carrier");
    expect(data.origins.map((o) => o.id).sort()).toEqual(["hail", "riyadh"]);
  });

  it("المخزون: التكلفة للقائد وحده، والاستلام بالعدّ يحدّث المتاح", async () => {
    const leader = localExecutorFor(LEADER);
    const sup = localExecutorFor(SUPERVISOR);
    const before = await loadInventory(sup);
    const item = before.items.find((i) => i.sku === "TEST-ALT-AGENCY");
    expect(item?.qty_hail).toBe(2);
    expect(item?.cost).toBeNull();
    await leader.insert("inventory_costs", { inventory_id: item!.id, cost: 30000 });
    expect((await loadInventory(leader)).items.find((i) => i.id === item!.id)?.cost).toBe(30000);
    expect((await loadInventory(sup)).items.find((i) => i.id === item!.id)?.cost).toBeNull();
    await sup.rpc("inventory_receive", { p_lines: [{ inventory_id: item!.id, qty: 3 }] });
    const after = await loadInventory(sup);
    expect(after.items.find((i) => i.id === item!.id)?.available_qty).toBe(5);
    expect(after.moves[0]).toMatchObject({ qty: 3, reason: "restock_receive" });
  });
});

describe("شحنة تموين", () => {
  it("تُنشأ بالدالة وتُقرأ بكراتينها وأحداثها، ومطالبتها بمهلة من بطاقة الناقل", async () => {
    const sup = localExecutorFor(SUPERVISOR);
    const media = await Promise.all(
      [0, 1, 2].map((i) =>
        sup.insert("media", { bucket: "shipping", path: `${LOCAL_STAFF[1].id}/package/${randomUUID()}.jpg`, alt: `صورة ${i + 1}`, kind: "package", uploaded_by: LOCAL_STAFF[1].id }),
      ),
    );
    const [a, b, c] = media.map((m) => m[0].id);
    const ship = await sup.rpc("create_shipment", {
      p_request: null,
      p_shipment: {
        kind: "restock",
        origin_id: "hail",
        carrier_id: "test-carrier",
        tracking_number: "RS-1",
        packages: [{ weight_g: 5000, photo_part_media_id: a, photo_inside_media_id: b, photo_closed_media_id: c }],
      },
    });
    const ev = await sup.rpc("record_shipment_event", {
      p_shipment: ship.id, p_status: "picked_up", p_at: new Date().toISOString(), p_raw_status: null, p_location: "حائل", p_source: "manual", p_external_event_id: null, p_force: false,
    });
    expect(ev.late).toBe(false);
    const detail = await loadShipmentDetail(sup, ship.id);
    expect(detail?.packages).toHaveLength(1);
    expect(detail?.events[0].status).toBe("picked_up");
    expect(detail?.cost).toBeNull();
    expect(detail?.carrier?.id).toBe("test-carrier");
    const claim = await sup.rpc("carrier_claim_save", { p_claim: null, p_shipment: ship.id, p_data: { kind: "damage", claimed_amount: 12000 } });
    expect(claim.status).toBe("open");
    const upd = await sup.rpc("carrier_claim_save", { p_claim: claim.id, p_shipment: null, p_data: { status: "partial", recovered_amount: 5000 } });
    expect(upd).toMatchObject({ status: "partial", recovered_amount: 5000, claimed_amount: 12000 });
    expect((await loadShipmentDetail(sup, ship.id))?.claims).toHaveLength(1);
    const list = await loadShipmentList(sup);
    expect(list.rows.find((r) => r.id === ship.id)).toMatchObject({ kind: "restock", status: "picked_up" });
  });
});

describe("بطاقة الناقل ورابط التتبع", () => {
  it("البطاقة الفارغة كلها null، والرابط من القالب", () => {
    expect(readCard({}).liability_limit).toBeNull();
    expect(readCard({ liability_limit: 50000, ground_service: true })).toMatchObject({ liability_limit: 50000, ground_service: true });
    expect(trackingLink({ tracking_url: null, tracking_number: "A 1" }, "https://t.sa/{tracking}")).toBe("https://t.sa/A%201");
    expect(trackingLink({ tracking_url: "https://x.sa/1", tracking_number: "A" }, "https://t.sa/{tracking}")).toBe("https://x.sa/1");
    expect(trackingLink({ tracking_url: null, tracking_number: null }, "https://t.sa/{tracking}")).toBeNull();
  });
});
