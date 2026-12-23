import "server-only";
/**
 * بذر طلبات اختبار للقاعدة المحلية فقط (e2e): ينقل طلباً حقيقياً بدوال القاعدة نفسها (اعتماد ودفع وتجهيز
 * وشحن وتسليم وفاتورة) إلى مرحلة معينة، فيختبر المتصفح «طلباتي» والتقييم والإرجاع والفاتورة بلا لوحة. لا يعمل
 * على Supabase ولا على Vercel ولا لغير أرقام الاختبار (المسار src/app/orders/dev-seed/route.ts يحرسه).
 */
import { addCalendarDays, riyadhDate, weekdayOf } from "@/lib/domain/working-hours";
import { checkoutSchema } from "@/lib/validation/order";
import { dbDriver, onVercel } from "@/lib/db/driver";
import { localExecutorFor, sessionExecutor, type Executor } from "@/lib/db/exec";
import { eq } from "@/lib/db/exec/types";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, localLeaderActor } from "@/lib/db/local/fixtures";
import { localDb } from "@/lib/db/local/instance";
import { storeMedia } from "@/lib/media/store";
import type { CartItem } from "./cart";
import { placeOrder } from "./submit";

export type SeedScenario = "delivered_booking" | "delivered_pickup" | "shipped_two_cartons" | "awaiting_vin" | "requested_pickup";

const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };
const ADDRESS = { recipient_name: "سعد الجازاني", recipient_phone: "0551234567", district: "الصفا", short_address: "JZNA1234" };
const VIN = "JTMHV05J604123456";

/** صورة PNG بنقطة واحدة لصور الكشفية في الاختبار */
const PNG_1X1 = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

export function devSeedAllowed(phone: string | null | undefined): boolean {
  return dbDriver() === "local" && !onVercel() && !!phone && (LOCAL_TEST_PHONES as readonly string[]).includes(phone);
}

type PartItem = CartItem & { item_type: "part"; grade: string };
const part = (item_ref: string): PartItem => ({ item_type: "part", item_ref, grade: "agency", quantity: 1, vehicle: CAMRY });

async function approvePaid(leader: Executor, id: string, total: number): Promise<void> {
  await leader.rpc("approve_request", { p_request: id, p_payment_type: "full", p_origin_id: "hail" });
  await leader.rpc("confirm_payment", { p_request: id, p_method: "manual_link", p_amount: total, p_reference: `seed-${id}` });
}

/** ينشئ الطلب بجلسة العميل الحالية ثم يقدّمه إلى مرحلة السيناريو بجلسة القائد المحلي */
export async function seedOrder(scenario: SeedScenario, customer: { id: string; name: string }, executor?: Executor): Promise<{ id: string; code: string; stage: string }> {
  const db = executor ?? (await sessionExecutor());
  const leader = localExecutorFor(localLeaderActor());
  const key = `seed-${scenario.replaceAll("_", "-")}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const build = (items: PartItem[], extra: Record<string, unknown>) =>
    checkoutSchema.parse({ idempotency_key: key, items, fulfillment: "pickup", consent: true, ...extra });
  const place = async (items: PartItem[], extra: Record<string, unknown> = {}) => {
    const res = await placeOrder({ db, customer }, build(items, extra));
    if (!res.ok) throw new Error(res.message);
    return res.request;
  };

  if (scenario === "requested_pickup") {
    const req = await place([part("headlamp")]);
    return { id: req.id, code: req.code, stage: req.stage };
  }
  if (scenario === "awaiting_vin") {
    const req = await place([part("headlamp")], { fulfillment: "ship", city_id: "jazan", address: ADDRESS });
    return { id: req.id, code: req.code, stage: req.stage };
  }
  if (scenario === "delivered_booking") {
    // حجز ميزان عندنا: الموعد من الغد بلا جمعة، يعتمده القائد ويمرّ بالتركيب حتى التسليم فتصدر وثيقته
    let day = addCalendarDays(riyadhDate(Date.now()), 1);
    while (weekdayOf(day) === 5) day = addCalendarDays(day, 1);
    const row = await db.rpc("submit_order", {
      payload: {
        idempotency_key: key,
        kind: "booking",
        vehicle: { vehicle_slug: CAMRY.vehicle_slug, generation_id: CAMRY.generation_id, label: CAMRY.label },
        service_key: "alignment",
        service_label: "ميزان أذرعة بالكمبيوتر",
        services: [{ service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر" }],
        slot_date: day,
        slot_time: "17:00",
        consent: { order_messages: true, text: "بإرسال الطلب توافق إننا نراسلك على واتساب برقمك بخصوص هذا الطلب." },
      },
    });
    await leader.rpc("approve_request", { p_request: row.id, p_payment_type: "cash", p_approved_date: day, p_approved_time: "17:00" });
    // الكشفية بقراءات الميزان وصورتَي قبل وبعد (media:<id> كما يحفظها المشرف من اللوحة) قبل التسليم، فتنسخها الوثيقة
    const photos = await Promise.all(
      (["before", "after"] as const).map(async (key) => {
        const saved = await storeMedia({ db: leader, uploaderId: LOCAL_STAFF[0].id, kind: "document_photo", alt: key === "before" ? "قبل" : "بعد", bytes: PNG_1X1, type: "image/png", width: 1, height: 1 });
        return { key, label: key === "before" ? "قبل" : "بعد", image_url: `media:${saved.id}` };
      }),
    );
    await leader.update("requests", { kashfiya: { photos } }, [eq("id", row.id)]);
    for (const [from, to] of [["confirmed", "prep"], ["prep", "install"], ["install", "ready"], ["ready", "delivered"]] as const) {
      await leader.rpc("transition_request", { p_request: row.id, p_expected: from, p_to: to });
    }
    // الكاش في المركز يؤكده المشرف، ثم تصدر الفاتورة
    const done = await db.selectOne("requests", { columns: ["total"], filters: [eq("id", row.id)] });
    await leader.rpc("confirm_payment", { p_request: row.id, p_method: "cash", p_amount: done?.total ?? 0 });
    await leader.rpc("issue_invoice", { p_request: row.id });
    return { id: row.id, code: row.code, stage: "delivered" };
  }
  if (scenario === "delivered_pickup") {
    const req = await place([part("headlamp")]);
    await approvePaid(leader, req.id, req.total ?? 0);
    for (const [from, to] of [["paid", "prep"], ["prep", "ready"], ["ready", "delivered"]] as const) {
      await leader.rpc("transition_request", { p_request: req.id, p_expected: from, p_to: to });
    }
    await leader.rpc("issue_invoice", { p_request: req.id });
    return { id: req.id, code: req.code, stage: "delivered" };
  }
  // shipped_two_cartons: كرتونان مع الناقل
  const req = await place([part("headlamp"), part("headlamp")], { fulfillment: "ship", city_id: "jazan", address: ADDRESS, vin: VIN });
  await approvePaid(leader, req.id, req.total ?? 0);
  await leader.rpc("transition_request", { p_request: req.id, p_expected: "paid", p_to: "prep" });
  const pg = await localDb();
  await pg.query("update public.request_items set part_number = 'P-1', matched_at = now() where request_id = $1", [req.id]);
  const media: string[] = [];
  for (let i = 0; i < 3; i++) {
    const r = await pg.query<{ id: string }>("insert into public.media (bucket, path, alt, kind) values ('shipping', $1, 'صورة الكرتون', 'package') returning id", [`seed/${i}-${Date.now()}.jpg`]);
    media.push(r[0].id);
  }
  const pkg = { length_cm: 70, width_cm: 40, height_cm: 35, weight_g: 3200, photo_part_media_id: media[0], photo_inside_media_id: media[1], photo_closed_media_id: media[2] };
  // الوصول المتوقع كما يحفظه نموذج الشحنة في اللوحة: يوم يختاره المشرف بساعة حفظ ثابتة 12:00
  const expected_at = `${riyadhDate(new Date(Date.now() + 3 * 86_400_000))}T12:00:00+03:00`;
  await leader.rpc("create_shipment", { p_request: req.id, p_shipment: { carrier_id: "test-carrier", tracking_number: `TRK-${req.id.slice(0, 8)}`, expected_at, packages: [pkg, pkg] } });
  await leader.rpc("transition_request", { p_request: req.id, p_expected: "prep", p_to: "shipped" });
  return { id: req.id, code: req.code, stage: "shipped" };
}

/** ينقل طلباً شُحن إلى «تم التسليم» ويصدر فاتورته (بعد تأكيد وصوله) */
export async function deliverShipped(requestId: string): Promise<void> {
  const leader = localExecutorFor(localLeaderActor());
  await leader.rpc("transition_request", { p_request: requestId, p_expected: "shipped", p_to: "delivered" });
  await leader.rpc("issue_invoice", { p_request: requestId });
}
