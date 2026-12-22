/**
 * ما بعد الطلب على القاعدة المحلية (PGlite بنفس الترحيلات وبيانات الاختبار) — معايير القبول في برومت v3.0:
 * «طلباتي» تقرأ بجلسة العميل مع موعد الرد بالدوام، وإلغاء قبل الدفع، وكرتونان يصل منهما واحد فيفتح «تحتاج
 * تدخل» ولا يُغلق الطلب، والفاتورة بعد التسليم، والتقييم لمرة واحدة بالرمز، والإرجاع خلال المدة بإيصال برقمه
 * ووقته، والإرجاع لطلب غير مسلَّم يُرفض.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLocalExecutor } from "@/lib/db/exec/local";
import { DbError, eq, type Actor, type Executor } from "@/lib/db/exec/types";
import { LOCAL_TEST_PHONES, authPhone, localLeaderActor, localTestUserId } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb, type LocalDb } from "@/lib/db/local/instance";
import { checkoutSchema, type CheckoutInput } from "@/lib/validation/order";
import type { CartItem } from "./cart";
import { arrivalCheck, customerCancel, customerResume, submitReturn } from "./after";
import { seedOrder } from "./dev-seed";
import { getMyDocumentRow, getMyOrder, listMyOrders } from "./mine";
import { placeOrder } from "./submit";

const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };
const ADDRESS = { recipient_name: "سعد الجازاني", recipient_phone: "0551234567", district: "الصفا", short_address: "JZNA1234" };
const VIN = "JTMHV05J604123456";

type PartItem = CartItem & { item_type: "part"; grade: string };
const item = (item_ref: string): PartItem => ({ item_type: "part", item_ref, grade: "agency", quantity: 1, vehicle: CAMRY });

describe("ما بعد الطلب: طلباتي والإلغاء والوصول والفاتورة والتقييم والإرجاع", () => {
  let db: LocalDb;
  const phone = LOCAL_TEST_PHONES[6];
  const customer = { role: "authenticated" as const, sub: localTestUserId(phone)!, phone: authPhone(phone) };
  const mine = (): Executor => createLocalExecutor(customer);
  const leader = (): Executor => createLocalExecutor(localLeaderActor());
  const anon = (): Executor => createLocalExecutor({ role: "anon" });
  let n = 0;

  async function place(extra: Partial<CheckoutInput>) {
    const input = checkoutSchema.parse({ idempotency_key: `after-${Date.now()}-${n++}`, items: [item("headlamp")], fulfillment: "pickup", consent: true, ...extra });
    const res = await placeOrder({ db: mine(), customer: { id: customer.sub, name: "عميل ما بعد الطلب" } }, input);
    if (!res.ok) throw new Error(`placeOrder: ${res.message}`);
    return res.request;
  }

  async function approvePaid(id: string, total: number) {
    await leader().rpc("approve_request", { p_request: id, p_payment_type: "full", p_origin_id: "hail" });
    await leader().rpc("confirm_payment", { p_request: id, p_method: "manual_link", p_amount: total, p_reference: `pay-${id}` });
  }

  beforeAll(async () => {
    await resetLocalDb();
    db = await localDb();
    await mine().rpc("ensure_customer", { p_name: "عميل ما بعد الطلب" });
  }, 120_000);

  afterAll(async () => {
    await resetLocalDb();
  });

  it("طلباتي: الطلب يظهر بموعد الرد، والإلغاء قبل الدفع يغلقه، وبعد الدفع يُرفض", async () => {
    const req = await place({});
    const list = await listMyOrders(mine(), customer.sub);
    const row = list.find((o) => o.id === req.id);
    expect(row).toMatchObject({ stage: "requested", payment_status: "unpaid", kind: "part" });
    expect(row?.deadline_text).toMatch(/^نرد قبل /);

    const cancelled = await customerCancel(mine(), req.id, "غيّرت رأيي");
    expect(cancelled).toMatchObject({ stage: "cancelled", cancel_reason: "غيّرت رأيي" });
    expect((await getMyOrder(mine(), customer.sub, req.id))?.stage).toBe("cancelled");

    const paid = await place({});
    await approvePaid(paid.id, paid.total ?? 0);
    await expect(customerCancel(mine(), paid.id)).rejects.toBeInstanceOf(DbError);
    // غيري ما يقرأ طلبي
    const other: Actor = { role: "authenticated", sub: localTestUserId(LOCAL_TEST_PHONES[7])!, phone: authPhone(LOCAL_TEST_PHONES[7]) };
    expect(await getMyOrder(createLocalExecutor(other), other.sub, paid.id)).toBeNull();
  });

  it("نقص رقم الهيكل: «بانتظار بيانات منك» والعدّاد متوقف، والاستئناف برقم الهيكل يعيده تحت المراجعة", async () => {
    const req = await place({ items: [item("headlamp")], fulfillment: "ship", city_id: "jazan", address: ADDRESS });
    expect(req.stage).toBe("awaiting_data");
    const view = await getMyOrder(mine(), customer.sub, req.id);
    expect(view?.awaiting_fields).toContain("vin");
    expect(view?.deadline_text).toMatch(/متوقف/);
    const resumed = await customerResume(mine(), req.id, { vin: VIN });
    expect(resumed).toMatchObject({ stage: "requested", vin: VIN, awaiting_since: null });
    expect(Number(resumed.paused_ms)).toBeGreaterThanOrEqual(0);
  });

  it("كرتونان: يصل واحد فيفتح «تحتاج تدخل» ولا يُغلق الطلب، ثم التسليم بفاتورة وتقييم لمرة واحدة وإرجاع بإيصال", async () => {
    const req = await place({ items: [item("headlamp"), item("headlamp")], fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN });
    expect(req.stage).toBe("requested");
    await approvePaid(req.id, req.total ?? 0);
    await leader().rpc("transition_request", { p_request: req.id, p_expected: "paid", p_to: "prep" });
    await db.query("update public.request_items set part_number = 'P-1', matched_at = now() where request_id = $1", [req.id]);
    const media: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await db.query<{ id: string }>("insert into public.media (bucket, path, alt, kind) values ('shipping', $1, 'صورة الكرتون', 'package') returning id", [`after/${i}-${Date.now()}.jpg`]);
      media.push(r[0].id);
    }
    const pkg = { length_cm: 70, width_cm: 40, height_cm: 35, weight_g: 3200, photo_part_media_id: media[0], photo_inside_media_id: media[1], photo_closed_media_id: media[2] };
    await leader().rpc("create_shipment", { p_request: req.id, p_shipment: { carrier_id: "test-carrier", tracking_number: `TRK-${req.id.slice(0, 8)}`, packages: [pkg, pkg] } });
    await leader().rpc("transition_request", { p_request: req.id, p_expected: "prep", p_to: "shipped" });

    let view = await getMyOrder(mine(), customer.sub, req.id);
    expect(view).toMatchObject({ stage: "shipped" });
    expect(view?.shipments[0]).toMatchObject({ cartons: 2, tracking_number: expect.stringMatching(/^TRK-/) });

    const check = await arrivalCheck(mine(), req.id, 1, true, "وصل كرتون واحد");
    expect(check).toMatchObject({ cartons_expected: 2, cartons_received: 1, ok: true, actor_type: "customer" });
    view = await getMyOrder(mine(), customer.sub, req.id);
    expect(view).toMatchObject({ stage: "shipped", needs_attention: "arrival_incomplete" });
    expect(view?.arrival).toMatchObject({ cartons_expected: 2, cartons_received: 1 });

    // الإرجاع قبل التسليم يُرفض
    await expect(submitReturn(mine(), { request: req.id, type: "withdrawal", items: [{ request_item_id: view!.lines[0].id, quantity: 1 }] })).rejects.toMatchObject({ dbMessage: "stage_mismatch" });

    await leader().rpc("transition_request", { p_request: req.id, p_expected: "shipped", p_to: "delivered" });
    // الفاتورة يصدرها المشرف من اللوحة بعد التسليم
    await leader().rpc("issue_invoice", { p_request: req.id });
    view = await getMyOrder(mine(), customer.sub, req.id);
    expect(view?.stage).toBe("delivered");
    expect(view?.invoice).toMatchObject({ is_trial: true });
    expect(view?.document).toBeNull();
    expect(view?.review).toMatchObject({ used: false });

    // التقييم برمزه مرة واحدة
    const token = view!.review!.token;
    const info = await anon().rpc("token_review", { p_token: token });
    expect(info).toMatchObject({ used: false, kind: "part", fulfillment: "ship" });
    await anon().rpc("submit_review", { p_token: token, p_review: { part_rating: 5, packing_rating: 4, delivery_rating: 5, matched: true, comment: "ممتاز" } });
    await expect(anon().rpc("submit_review", { p_token: token, p_review: { part_rating: 1 } })).rejects.toMatchObject({ dbMessage: "review_unavailable" });
    expect((await getMyOrder(mine(), customer.sub, req.id))?.review?.used).toBe(true);

    // الفاتورة برمزها: بلا عنوان التسليم والجوال مخفي جزئياً
    const invoice = await anon().rpc("token_invoice", { p_token: view!.invoice!.token });
    expect(invoice).toMatchObject({ request_code: req.code, is_trial: true });
    expect(JSON.stringify(invoice)).not.toContain(ADDRESS.short_address);
    expect(invoice?.buyer.phone ?? "").toContain("•");

    // الإرجاع خلال المدة: إيصال برقمه
    const ret = await submitReturn(mine(), { request: req.id, type: "withdrawal", reason: "", items: [{ request_item_id: view!.lines[0].id, quantity: 1 }] });
    expect(ret).toMatchObject({ type: "withdrawal", status: "submitted", reason: null });
    expect(ret.receipt_number).toMatch(/^TD-R-\d{5}$/);
    expect((await getMyOrder(mine(), customer.sub, req.id))?.returns).toHaveLength(1);

    // التلف يشترط صورة، وبعد مدة الإرجاع يُرفض العدول
    await expect(submitReturn(mine(), { request: req.id, type: "transit_damage", items: [{ request_item_id: view!.lines[0].id, quantity: 1 }] })).rejects.toMatchObject({ dbMessage: "photos_required" });
    await db.query("update public.requests set delivered_at = now() - interval '9 days' where id = $1", [req.id]);
    await expect(submitReturn(mine(), { request: req.id, type: "withdrawal", items: [{ request_item_id: view!.lines[0].id, quantity: 1 }] })).rejects.toMatchObject({ dbMessage: "return_window_closed" });
    expect(await mine().count("returns", [eq("request_id", req.id)])).toBe(1);
  });

  it("حجز عندنا: وثيقة الصيانة تصدر عند التسليم وتُقرأ برمزها، وطلب القطعة المشحونة بفاتورة بلا وثيقة", async () => {
    const booking = await seedOrder("delivered_booking", { id: customer.sub, name: "عميل ما بعد الطلب" }, mine());
    const view = await getMyOrder(mine(), customer.sub, booking.id);
    expect(view).toMatchObject({ kind: "booking", stage: "delivered" });
    expect(view?.document?.number).toMatch(/^TD-K-\d+$/);
    expect(view?.invoice).not.toBeNull();
    const doc = await getMyDocumentRow(mine(), customer.sub, booking.id);
    expect(doc?.row).toMatchObject({ number: view?.document?.number, request_id: booking.id });
    const publicDoc = await anon().rpc("token_document", { p_token: view!.document!.token });
    expect(publicDoc?.customer_phone_masked).toContain("•");
    expect(publicDoc?.services.length).toBeGreaterThan(0);

    const parts = await seedOrder("delivered_pickup", { id: customer.sub, name: "عميل ما بعد الطلب" }, mine());
    const partsView = await getMyOrder(mine(), customer.sub, parts.id);
    expect(partsView).toMatchObject({ kind: "part", fulfillment: "pickup", stage: "delivered", document: null });
    expect(partsView?.invoice).not.toBeNull();
  });
});
