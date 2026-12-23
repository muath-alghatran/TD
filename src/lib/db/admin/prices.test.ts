/**
 * قراءات شاشات الأسعار على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار): القائد يرى الأسعار
 * والتكلفة والسجل، والمشرف يقرأ الأسعار العامة ولا يرى صفاً من التكلفة.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PUBLIC_SETTING_DEFAULTS } from "@/lib/db/content";
import { localExecutorFor } from "@/lib/db/exec";
import type { Actor } from "@/lib/db/exec/types";
import { LOCAL_STAFF, localLeaderActor, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import {
  countOpenPriceRequests,
  loadKeysTasfiyaPricing,
  loadLaborPricing,
  loadMarginReport,
  loadPartPricing,
  loadPartsPricing,
  loadPriceRequests,
  loadTowPricing,
  loadWarrantyTable,
  scopesFor,
} from "./prices";

const LEADER = localLeaderActor();
const SUPERVISOR: Actor = { role: "authenticated", sub: LOCAL_STAFF[1].id, aal: "aal1", email: staffEmail(LOCAL_STAFF[1].username) };

beforeAll(async () => {
  await localDb();
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

describe("قراءات الأسعار", () => {
  it("جدول القطع: كل قطعة بخانة لكل جودة، والدينمو وكالة مسعّر", async () => {
    const pricing = await loadPartsPricing(localExecutorFor(LEADER));
    expect(pricing.grades.length).toBeGreaterThan(0);
    const alternator = pricing.rows.find((r) => r.part_key === "alternator");
    expect(alternator).toBeDefined();
    expect(alternator!.cells.agency.price).toBe(85000);
    for (const g of pricing.grades) expect(alternator!.cells[g.key]).toBeDefined();
  });

  it("صفحة القطعة: السعر العام والسجل، وقطعة غير موجودة ترجع null", async () => {
    const db = localExecutorFor(LEADER);
    const detail = await loadPartPricing(db, "alternator");
    expect(detail?.general.agency.price).toBe(85000);
    expect(detail?.vehicles.length).toBeGreaterThan(0);
    expect(await loadPartPricing(db, "no-such-part")).toBeNull();
  });

  it("شغل اليد يحمل «أخرى»، والسطحة فارغة الشرائح في البداية", async () => {
    const db = localExecutorFor(LEADER);
    const labor = await loadLaborPricing(db);
    expect(labor.rows.at(-1)?.slug).toBe("other");
    const tow = await loadTowPricing(db);
    expect(Array.isArray(tow.bands)).toBe(true);
    expect(tow.city.length).toBeGreaterThan(0);
  });

  it("المفاتيح والتصفية والضمان تُقرأ", async () => {
    const db = localExecutorFor(LEADER);
    const keys = await loadKeysTasfiyaPricing(db);
    expect(keys.grades.length).toBeGreaterThan(0);
    const warranty = await loadWarrantyTable(db);
    expect(warranty.rows.length).toBeGreaterThan(0);
  });

  it("طلبات التسعير المفتوحة مرتبة ومعدودة", async () => {
    const db = localExecutorFor(LEADER);
    const requests = await loadPriceRequests(db, PUBLIC_SETTING_DEFAULTS as never);
    expect(await countOpenPriceRequests(db)).toBe(requests.length);
    const rank = (v: (typeof requests)[number]) => (v.due ? 0 : v.paused ? 1 : 2);
    for (let i = 1; i < requests.length; i++) expect(rank(requests[i])).toBeGreaterThanOrEqual(rank(requests[i - 1]));
  });

  it("المشرف لا يرى أي صف تكلفة في تقرير الهامش، والقائد يراه إن وُجد", async () => {
    const asSupervisor = await loadMarginReport(localExecutorFor(SUPERVISOR));
    expect(asSupervisor.rows.every((r) => r.cost === null && r.margin_percent === null)).toBe(true);
    const asLeader = await loadMarginReport(localExecutorFor(LEADER));
    expect(asLeader.rows.length).toBeGreaterThan(0);
  });

  it("scopesFor: رسوم الشحن لهذا الطلب فقط، والقطعة بجيلها لهذه السيارة أولاً", () => {
    expect(scopesFor({ item_type: "shipping", item_ref: null, generation_id: null })).toEqual(["request"]);
    expect(scopesFor({ item_type: "part", item_ref: "alternator", generation_id: "g1" })).toEqual(["generation", "general", "request"]);
    expect(scopesFor({ item_type: "part", item_ref: "alternator", generation_id: null })).toEqual(["general", "request"]);
    expect(scopesFor({ item_type: "labor", item_ref: "other", generation_id: null })).toEqual(["request", "general"]);
    expect(scopesFor({ item_type: "key_set", item_ref: "k", generation_id: "g1" })).toEqual(["general", "request"]);
  });
});
