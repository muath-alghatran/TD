import { describe, expect, it } from "vitest";
import { buildBellList, parseReadIds, serializeReadIds } from "./bell-model";
import type { BellItem } from "../today/types";

const order: BellItem = { id: "order:1", kind: "new_order", title: "طلب جديد TD-00001", body: "حجز", href: "/orders/TD-00001", at: "2026-12-20T09:00:00Z" };
const risk: BellItem = { id: "promise:2", kind: "promise_risk", title: "الوعد مهدد", body: null, href: null, at: "2026-12-20T09:05:00Z" };

describe("buildBellList", () => {
  it("اللقطة الأولى لا ترنّ", () => {
    const list = buildBellList({ items: [order, risk], known: null, read: new Set(), firstSeen: new Map(), quiet: false });
    expect(list.every((n) => !n.alert)).toBe(true);
  });
  it("الجديد بعد التحميل يرنّ، والمعروف لا", () => {
    const list = buildBellList({ items: [order, risk], known: new Set(["order:1"]), read: new Set(), firstSeen: new Map(), quiet: false });
    expect(list.find((n) => n.id === "order:1")?.alert).toBe(false);
    expect(list.find((n) => n.id === "promise:2")?.alert).toBe(true);
  });
  it("ساعات بلا تذكيرات: الطلب الجديد يرنّ والتذكير لا", () => {
    const list = buildBellList({ items: [order, risk], known: new Set(), read: new Set(), firstSeen: new Map(), quiet: true });
    expect(list.find((n) => n.kind === "new_order")?.alert).toBe(true);
    expect(list.find((n) => n.kind === "promise_risk")?.alert).toBe(false);
  });
  it("المقروء محفوظ، ووقت التنبيه من أول ظهور", () => {
    const list = buildBellList({ items: [risk], known: new Set(["promise:2"]), read: new Set(["promise:2"]), firstSeen: new Map([["promise:2", "2026-12-20T08:00:00Z"]]), quiet: false });
    expect(list[0].read).toBe(true);
    expect(list[0].at).toBe("2026-12-20T08:00:00Z");
  });
});

describe("المقروء المحفوظ", () => {
  it("تحليل آمن", () => {
    expect([...parseReadIds(null)]).toEqual([]);
    expect([...parseReadIds("{x")]).toEqual([]);
    expect([...parseReadIds('["a",1,"b"]')]).toEqual(["a", "b"]);
    expect(parseReadIds(serializeReadIds(new Set(["a", "b"]))).has("b")).toBe(true);
  });
});
