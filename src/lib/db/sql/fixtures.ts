/**
 * بيانات اختبار فوق القاعدة المبذورة: القائد ومشرفان وعملاء، ومدينة جازان مفعّلة بمنطقة رسوم وشرائح
 * وناقل وموعد استلام (كلها قيم اختبار لا تدخل البذرة)، وكراتين افتراضية لأنواع بعينها.
 */
import type { Actor, TestDb } from "./harness";
import { createCustomer, createStaff } from "./harness";

export interface Team {
  leader: { id: string; actor: Actor; actorAal1: Actor };
  /** مشرف بكل الصلاحيات القابلة للمنح عدا الاسترداد */
  supervisor: { id: string; actor: Actor };
  /** مشرف بلا أي صلاحية */
  viewer: { id: string; actor: Actor };
}

let counter = 0;
function uniq(prefix: string): string {
  counter += 1;
  return `${prefix}${counter}${Math.floor(Math.random() * 1e6)}`;
}

export async function createTeam(t: TestDb): Promise<Team> {
  const leader = await createStaff(t, uniq("leader"), "leader");
  const supervisor = await createStaff(t, uniq("sup"), "supervisor", [
    "approve", "confirm_payment", "cancel", "ship", "edit_content", "edit_catalog", "reports",
  ]);
  const viewer = await createStaff(t, uniq("viewer"), "supervisor", []);
  return { leader, supervisor, viewer };
}

let phoneSeq = 10000000;
/** جوال اختبار فريد 05xxxxxxxx */
export function testPhone(): string {
  phoneSeq += 1;
  return `05${String(phoneSeq).padStart(8, "0").slice(-8)}`;
}

export async function newCustomer(t: TestDb, name = "عميل تجربة") {
  return createCustomer(t, testPhone(), name);
}

/** عنوان كامل في مدينة */
export async function addAddress(t: TestDb, customer: { id: string; actor: Actor }, cityId: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const row = { recipient_name: "مستلم تجربة", recipient_phone: "0500000001", district: "حي تجربة", short_address: "ABCD1234", ...overrides };
  const rows = await t.run<{ id: string }>(
    customer.actor,
    `insert into public.addresses (customer_id, city_id, recipient_name, recipient_phone, district, short_address)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [customer.id, cityId, row.recipient_name, row.recipient_phone, row.district, row.short_address],
  );
  return rows[0].id;
}

/**
 * جازان مفعّلة للتوصيل: منطقة «z-south» بشرائح طرود 5 و10 و20 و30 كجم ونقل مدن حتى 200 كجم، وناقل
 * اختبار برمز للمدينة وموعد استلام من المصدرين. القيم للاختبار فقط.
 */
export async function setupJazan(t: TestDb): Promise<void> {
  await t.exec(`
    insert into public.fee_zones (id, name, sort) values ('z-south', 'منطقة اختبار', 1) on conflict do nothing;
    insert into public.shipping_rates (fee_zone_id, lane, max_weight_kg, fee) values
      ('z-south', 'parcel', 5, 2500), ('z-south', 'parcel', 10, 3500), ('z-south', 'parcel', 20, 5000),
      ('z-south', 'parcel', 30, 7000), ('z-south', 'freight', 200, 20000)
    on conflict do nothing;
    insert into public.carriers (id, name, kind, active) values ('test-carrier', 'ناقل اختبار', 'platform', true) on conflict do nothing;
    insert into public.carrier_pickups (carrier_id, origin_id, pickup_time) values
      ('test-carrier', 'hail', '16:30'), ('test-carrier', 'riyadh', '16:30')
    on conflict do nothing;
    update public.cities set fee_zone_id = 'z-south', carrier_codes = '{"test-carrier": "JZN"}' where id = 'jazan';
    update public.cities set active = true where id = 'jazan';
  `);
}

/** كرتون افتراضي لنوع قطعة (قيمة اختبار) */
export async function setBox(t: TestDb, partKey: string, box: { l: number; w: number; h: number; weight_kg: number }, extra: Record<string, unknown> = {}): Promise<void> {
  await t.query(
    `update public.part_types set default_box = $2::jsonb,
       separate_carton = coalesce($3::boolean, separate_carton), ship_policy = coalesce($4, ship_policy)
     where key = $1`,
    [partKey, JSON.stringify(box), extra.separate_carton ?? null, extra.ship_policy ?? null],
  );
}

/** سعر عام بصلاحية القائد */
export async function setGeneralPrice(t: TestDb, leader: Actor, itemType: string, ref: string, grade: string | null, price: number): Promise<void> {
  await t.run(leader, "select public.set_price($1, $2, $3, null, $4::jsonb)", [itemType, ref, grade, JSON.stringify({ price })]);
}

let keySeq = 0;
export function idempotencyKey(): string {
  keySeq += 1;
  return `test-key-${Date.now()}-${keySeq}-${Math.floor(Math.random() * 1e9)}`;
}

export const CONSENT = { order_messages: true, text: "أوافق على رسائل الطلب على واتساب" } as const;

export interface PartOrderInput {
  items: { item_ref: string; grade?: string; quantity?: number; generation_id?: string | null; vehicle_slug?: string | null }[];
  fulfillment: "fit" | "pickup" | "ship" | "local";
  city_id?: string | null;
  address_id?: string | null;
  vin?: string | null;
  key?: string;
}

/** طلب قطع بجلسة العميل — يعيد صف الطلب */
export async function submitPartOrder(t: TestDb, customer: { actor: Actor }, input: PartOrderInput) {
  const payload = {
    idempotency_key: input.key ?? idempotencyKey(),
    kind: "part",
    customer_name: "عميل تجربة",
    service_key: input.items[0]?.item_ref,
    service_label: "قطع",
    items: input.items.map((i) => ({
      item_type: "part",
      item_ref: i.item_ref,
      grade: i.grade ?? "agency",
      quantity: i.quantity ?? 1,
      vehicle: { vehicle_slug: i.vehicle_slug ?? null, generation_id: i.generation_id ?? null, label: "سيارة تجربة" },
    })),
    fulfillment: input.fulfillment,
    city_id: input.city_id ?? null,
    address_id: input.address_id ?? null,
    vin: input.vin ?? null,
    consent: CONSENT,
  };
  const rows = await t.run<Record<string, unknown>>(customer.actor, "select * from public.submit_order($1::jsonb)", [JSON.stringify(payload)]);
  return rows[0] as { id: string; code: string; stage: string; total: number | null; shipping_fee: number | null; items_subtotal: number | null; fee_basis: Record<string, unknown> | null; awaiting_fields: string[] | null; payment_status: string };
}

/** رسالة الخطأ من قاعدة PGlite */
export async function errorOf(promise: Promise<unknown>): Promise<{ message: string; code?: string; detail?: string }> {
  try {
    await promise;
  } catch (error) {
    const e = error as { message: string; code?: string; detail?: string };
    return { message: e.message, code: e.code, detail: e.detail };
  }
  throw new Error("كان متوقعاً أن يُرفض الاستعلام");
}
