/**
 * مسار القطع على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار) — معايير القبول في برومت v3.0 §8:
 * سلة لجازان (قطعتان والرسوم من المنطقة وشريحة الوزن)، وشمعة لجازان (الوزن المحتسب من حجم الكرتون يحدد
 * الشريحة)، وبطارية مع التوصيل (يُمنع بسببه)، والتوصيل مطفأ (طلب يُرسل للقاعدة مباشرة يُرفض)، والإرسال
 * المكرر (طلب واحد وعنوان واحد)، ونقص رقم الهيكل («بانتظار بيانات منك»)، وطلب التسعير، ودمج السلة.
 * المعاينة التي يراها العميل (buildOrderPreview) تطابق ما تحفظه القاعدة في الطلب.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLocalExecutor } from "@/lib/db/exec/local";
import { eq, type Actor } from "@/lib/db/exec/types";
import { LOCAL_TEST_PHONES, authPhone, localTestUserId } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb, type LocalDb } from "@/lib/db/local/instance";
import { addCalendarDays, riyadhDate, weekdayOf } from "@/lib/domain/working-hours";
import { checkoutSchema, ORDER_MESSAGES_CONSENT_TEXT, type CheckoutInput } from "@/lib/validation/order";
import type { CartItem } from "./cart";
import { buildOrderPreview } from "./preview";
import { buildOrderPayload, loadOrderTables, mergeAccountCart, placeOrder, readAccountCart, saveAccountCart } from "./submit";

const J200 = { vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" };
const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };

/** بند قطعة كما يرسله المتصفح (النوع والجودة محددان) */
type PartItem = CartItem & { item_type: "part"; grade: string };

function part(item_ref: string, quantity = 1, vehicle: CartItem["vehicle"] = CAMRY, grade = "agency"): PartItem {
  return { item_type: "part", item_ref, grade, quantity, vehicle };
}

const ADDRESS = { recipient_name: "سعد الجازاني", recipient_phone: "0551234567", district: "الصفا", short_address: "JZNA1234" };
const VIN = "JTMHV05J604123456";

/** أول يوم يُحجز: من الغد، بلا جمعة */
function bookableDay(): string {
  let day = addCalendarDays(riyadhDate(Date.now()), 1);
  while (weekdayOf(day) === 5) day = addCalendarDays(day, 1);
  return day;
}

describe("مسار القطع: السلة والإتمام على القاعدة", () => {
  let db: LocalDb;
  const phone = LOCAL_TEST_PHONES[5];
  const customer: Actor = { role: "authenticated", sub: localTestUserId(phone)!, phone: authPhone(phone) };
  const exec = () => createLocalExecutor(customer);
  const ctx = () => ({ db: exec(), customer: { id: customer.sub, name: "عميل السلة" } });
  let n = 0;

  function input(extra: Partial<CheckoutInput>): CheckoutInput {
    return { idempotency_key: `cart-${Date.now()}-${n++}`, items: [part("headlamp")], fulfillment: "pickup", consent: true, ...extra };
  }

  async function place(extra: Partial<CheckoutInput>) {
    return placeOrder(ctx(), checkoutSchema.parse(input(extra)));
  }

  async function itemsOf(requestId: string) {
    return exec().select("request_items", { filters: [eq("request_id", requestId)], order: [{ column: "sort" }] });
  }

  async function setSetting(key: string, value: unknown) {
    await db.query("update public.settings set value = $1::jsonb where key = $2", [JSON.stringify(value), key]);
  }

  beforeAll(async () => {
    await resetLocalDb();
    db = await localDb();
    await exec().rpc("ensure_customer", { p_name: "عميل السلة" });
  }, 120_000);

  afterAll(async () => {
    await resetLocalDb();
  });

  it("سلة لجازان: قطعتان في كرتون واحد، والرسوم من منطقة المدينة وشريحة الوزن، والمعاينة تطابق المحفوظ", async () => {
    const items = [part("alternator", 1, J200), part("headlamp", 1, J200)];
    const tables = await loadOrderTables(items);
    const preview = buildOrderPreview(tables, { items, fulfillment: "ship", city_id: "jazan", at: new Date() });
    // دينمو J200 بسعر جيله 1200، وشمعة بالسعر العام 450. الكرتون: 18750 + 98000 سم³ ÷ 5000 = 23.35 ← 24 كجم ← شريحة 30
    expect(preview.lines.map((l) => [l.item_ref, l.unit_price, l.price_scope])).toEqual([
      ["alternator", 120000, "generation"],
      ["headlamp", 45000, "general"],
    ]);
    expect(preview.subtotal.subtotal).toBe(165000);
    expect(preview.shipping).toMatchObject({ state: "ok", fee: 8000, ground_only: true });
    expect(preview.total).toBe(173000);
    expect(preview.needs_vin).toBe(true);
    // جازان: من حائل 3-5 ومن الرياض 2-4، والتوريد 3-4 ← من 3 (مخزون حائل) إلى 9 (التوريد ثم الشحن من حائل)
    expect(preview.promise?.range).toEqual({ min: 3, max: 9 });
    expect(preview.promise?.delivery_text).toBe("التوصيل لباب البيت");

    const res = await place({ items, fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.request).toMatchObject({
      kind: "part",
      stage: "requested",
      payment_status: "unpaid",
      fulfillment: "ship",
      city_id: "jazan",
      vin: VIN,
      items_subtotal: 165000,
      shipping_fee: 8000,
      total: 173000,
      service_label: "دينمو وشمعة أمامية",
      promise_days_min: 3,
      promise_days_max: 9,
    });
    expect(res.request.code).toMatch(/^TD-\d{5,}$/);
    expect(res.request.fee_basis).toMatchObject({ zone_id: "test-south", lane: "parcel", chargeable_kg: 24, status: "ok" });
    const rows = await itemsOf(res.request.id);
    expect(rows.map((r) => [r.item_ref, r.grade, r.quantity, r.unit_price, r.vehicle?.generation_id])).toEqual([
      ["alternator", "agency", 1, 120000, J200.generation_id],
      ["headlamp", "agency", 1, 45000, J200.generation_id],
    ]);
    const address = await exec().selectOne("addresses", { filters: [eq("id", res.request.address_id)] });
    expect(address).toMatchObject({ city_id: "jazan", short_address: "JZNA1234", recipient_phone: "0551234567", is_default: true });
    // الموافقة تُحفظ بنصها، والتسويق لم يُحدَّد
    const row = await exec().selectOne("customers", { filters: [eq("id", customer.sub)] });
    expect(row).toMatchObject({ order_messages_consent_text: ORDER_MESSAGES_CONSENT_TEXT, marketing_consent: false });
    expect(row?.order_messages_consent_at).toBeTruthy();
  });

  it("شمعة لجازان: الوزن المحتسب من حجم الكرتون (70×40×35 ÷ 5000 = 19.6 ← 20) يحدد الشريحة لا وزنها الفعلي", async () => {
    const items = [part("headlamp")];
    const preview = buildOrderPreview(await loadOrderTables(items), { items, fulfillment: "ship", city_id: "jazan", at: new Date() });
    expect(preview.shipping).toMatchObject({ state: "ok", fee: 6000 });
    const res = await place({ items, fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN, marketing: true });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // وزنها الفعلي 5 كجم (شريحة 5 = 35 ر.س)، والمحتسب 20 كجم (شريحة 20 = 60 ر.س)
    expect(res.request).toMatchObject({ shipping_fee: 6000, items_subtotal: 45000, total: 51000 });
    expect(res.request.fee_basis).toMatchObject({ chargeable_kg: 20, lane: "parcel" });
    expect(res.request.fee_basis?.parcels[0]).toMatchObject({ actual_kg: 5, chargeable_kg: 20, rate_max_kg: 20 });
    // العنوان نفسه لا يتكرر، وموافقة التسويق حُفظت لأنه حددها
    expect(await exec().count("addresses", [eq("customer_id", customer.sub)])).toBe(1);
    expect((await exec().selectOne("customers", { filters: [eq("id", customer.sub)] }))?.marketing_consent).toBe(true);
  });

  it("بطارية مع التوصيل: يُمنع التوصيل ويظهر السبب، ويبقى الاستلام والتركيب", async () => {
    const items = [part("battery"), part("headlamp")];
    const preview = buildOrderPreview(await loadOrderTables(items), { items, fulfillment: "ship", city_id: "jazan", at: new Date() });
    const ship = preview.options.find((o) => o.key === "ship");
    expect(ship).toMatchObject({ visible: true, available: false });
    expect(ship?.reason).toContain("تُسلَّم في المركز فقط ولا تُشحن");
    expect(ship?.reason).toContain("اختر الاستلام من المركز أو التركيب عندنا");
    expect(preview.options.filter((o) => o.available).map((o) => o.key)).toEqual(["fit", "pickup"]);
    expect(preview.shipping.state).toBe("blocked");

    const res = await place({ items, fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN });
    expect(res).toMatchObject({ ok: false, field: "fulfillment" });
    if (!res.ok) expect(res.message).toContain("تُسلَّم في المركز فقط");
    // والقاعدة ترفضه أيضاً لو نودي الخادم مباشرة
    const parsed = checkoutSchema.parse(input({ items, fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN }));
    const payload = buildOrderPayload(parsed, { customerName: "عميل السلة", addressId: null, preview });
    await expect(exec().rpc("submit_order", { payload })).rejects.toMatchObject({ dbMessage: "centre_only" });
    // والاستلام من المركز يمر
    const pickup = await place({ items, fulfillment: "pickup" });
    expect(pickup.ok).toBe(true);
    if (pickup.ok) expect(pickup.request).toMatchObject({ fulfillment: "pickup", shipping_fee: null, city_id: null, address_id: null });
  });

  it("إرسال مكرر: نفس معرّف الإرسال يرجع الطلب نفسه، ولو أُرسل مرتين معاً", async () => {
    const key = `dup-${Date.now()}`;
    const values = checkoutSchema.parse(input({ idempotency_key: key, items: [part("headlamp", 2)], fulfillment: "ship", city_id: "riyadh", address: { ...ADDRESS, short_address: "RRRD2929", district: "العليا" }, vin: VIN }));
    const before = await exec().count("requests", [eq("customer_id", customer.sub)]);
    const [a, b] = await Promise.all([placeOrder(ctx(), values), placeOrder(ctx(), values)]);
    const c = await placeOrder(ctx(), values);
    expect(a.ok && b.ok && c.ok).toBe(true);
    if (!a.ok || !b.ok || !c.ok) return;
    expect(new Set([a.request.id, b.request.id, c.request.id]).size).toBe(1);
    expect(await exec().count("requests", [eq("customer_id", customer.sub)])).toBe(before + 1);
    expect(await exec().count("request_items", [eq("request_id", a.request.id)])).toBe(1);
  });

  it("نقص رقم الهيكل: الطلب «بانتظار بيانات منك» والعدّاد متوقف، ثم يكمل العميل فيستأنف", async () => {
    const res = await place({ items: [part("headlamp")], fulfillment: "ship", city_id: "jazan", address: ADDRESS });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.request).toMatchObject({ stage: "awaiting_data", awaiting_fields: ["vin"], vin: null });
    expect(res.request.awaiting_since).toBeTruthy();
    const resumed = await exec().rpc("customer_resume", { p_request: res.request.id, p_data: { vin: VIN } });
    expect(resumed).toMatchObject({ stage: "requested", vin: VIN, awaiting_since: null });
  });

  it("طلب تسعير: قطعة بلا سعر تُرسل «بعد التأكيد» وتفتح طلب تسعير للقائد بجيل السيارة", async () => {
    const items = [part("starter", 1, J200)];
    const preview = buildOrderPreview(await loadOrderTables(items), { items, fulfillment: "pickup", city_id: null, at: new Date() });
    expect(preview.lines[0]).toMatchObject({ unit_price: null, state: "ok" });
    expect(preview.subtotal).toMatchObject({ subtotal: null, unpriced_count: 1 });
    expect(preview.total).toBeNull();
    const res = await place({ items, fulfillment: "pickup" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.request).toMatchObject({ stage: "requested", items_subtotal: null, total: null });
    const [item] = await itemsOf(res.request.id);
    expect(item).toMatchObject({ item_ref: "starter", unit_price: null });
    const pending = await db.query<{ item_ref: string; generation_id: string; status: string }>(
      "select item_ref, generation_id, status from public.price_requests where request_id = $1",
      [res.request.id],
    );
    expect(pending).toEqual([{ item_ref: "starter", generation_id: J200.generation_id, status: "open" }]);
  });

  it("التركيب في المركز بموعده، والموعد خارج الدوام تُرفضه القاعدة", async () => {
    const day = bookableDay();
    const res = await place({ items: [part("alternator")], fulfillment: "fit", slot_date: day, slot_time: "09:30" });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.request).toMatchObject({ fulfillment: "fit", slot_date: day, slot_time: "09:30", items_subtotal: 85000, total: 85000, shipping_fee: null });
    const bad = await place({ items: [part("alternator")], fulfillment: "fit", slot_date: day, slot_time: "13:00" });
    expect(bad).toMatchObject({ ok: false, code: "invalid_slot" });
  });

  it("قطعة خرجت من المتجر أو جودة غريبة: تُرفض باسمها قبل القاعدة", async () => {
    const res = await place({ items: [part("headlamp"), part("no-such-part")], fulfillment: "pickup" });
    expect(res).toMatchObject({ ok: false, code: "unknown_item", field: "items" });
  });

  it("التوصيل مطفأ: الخيار يختفي، والطلب المرسل للخادم مباشرة يُرفض", async () => {
    await setSetting("city_delivery_enabled", false);
    try {
      const items = [part("headlamp")];
      const tables = await loadOrderTables(items);
      expect(tables.settings.city_delivery_enabled).toBe(false);
      const preview = buildOrderPreview(tables, { items, fulfillment: "ship", city_id: "jazan", at: new Date() });
      expect(preview.options.find((o) => o.key === "ship")).toMatchObject({ visible: false, available: false });
      expect(preview.options.filter((o) => o.visible).map((o) => o.key)).toEqual(["fit", "pickup"]);

      const before = await exec().count("requests", [eq("customer_id", customer.sub)]);
      const res = await place({ items, fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN });
      expect(res).toMatchObject({ ok: false, code: "delivery_disabled", field: "fulfillment" });
      // ولو تجاوز أحد الواجهة ونادى دالة القاعدة مباشرة
      const parsed = checkoutSchema.parse(input({ items, fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN }));
      const payload = buildOrderPayload(parsed, { customerName: "عميل السلة", addressId: null, preview });
      await expect(exec().rpc("submit_order", { payload })).rejects.toMatchObject({ dbMessage: "delivery_disabled" });
      expect(await exec().count("requests", [eq("customer_id", customer.sub)])).toBe(before);
    } finally {
      await setSetting("city_delivery_enabled", true);
    }
  });

  it("داخل حائل مطفأ افتراضياً: لا يظهر، ويُرفض لو أُرسل", async () => {
    const res = await place({ items: [part("headlamp")], fulfillment: "local", address: ADDRESS, vin: VIN });
    expect(res).toMatchObject({ ok: false, code: "local_delivery_disabled", field: "fulfillment" });
  });

  it("سلة الحساب: تُحفظ في carts، والدمج عند الدخول بالأكبر من الكميتين، والمرسل يخرج منها", async () => {
    const me = customer.sub;
    await saveAccountCart(exec(), me, [part("coil", 4), part("headlamp", 1)]);
    expect(await readAccountCart(exec(), me)).toEqual([part("coil", 4), part("headlamp", 1)]);
    const merged = await mergeAccountCart(exec(), me, [part("headlamp", 3), part("alternator", 1, J200)]);
    expect(merged).toEqual([part("coil", 4), part("headlamp", 3), part("alternator", 1, J200)]);
    // إعادة الدمج (رد ضائع ثم محاولة ثانية) لا تضاعف شيئاً
    expect(await mergeAccountCart(exec(), me, [part("headlamp", 3), part("alternator", 1, J200)])).toEqual(merged);
    const res = await place({ items: [part("headlamp", 3)], fulfillment: "pickup" });
    expect(res.ok).toBe(true);
    expect(await readAccountCart(exec(), me)).toEqual([part("coil", 4), part("alternator", 1, J200)]);
    // عميل آخر لا يرى السلة (RLS)
    const other: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[6])!, phone: authPhone(LOCAL_TEST_PHONES[6]) };
    await createLocalExecutor(other).rpc("ensure_customer", { p_name: "عميل آخر" });
    expect(await readAccountCart(createLocalExecutor(other), other.sub)).toEqual([]);
    expect(await createLocalExecutor(other).count("carts", [eq("customer_id", me)])).toBe(0);
  });
});
