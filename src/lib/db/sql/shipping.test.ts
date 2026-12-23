/**
 * الشحن (البرومت §5.5 ومعايير القبول §8، ومواصفة الشحن مع الملحقين): الشحنة اليدوية بلا الصور الثلاث
 * والوزن تُرفض، وأحداثها (تعذّر ثم إعادة، والأقدم «متأخر»)، و«وصلت سليمة؟» بكرتون من اثنين، وتفعيل المدن،
 * وتطابق رسوم الشحن في SQL مع shippingQuote في src/lib/domain/shipping.ts.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { shippingQuote, type ShippingPartType, type ShippingRate } from "@/lib/domain/shipping";
import { createTestDb, type TestDb } from "./harness";
import { addAddress, createTeam, errorOf, newCustomer, setBox, setGeneralPrice, setupJazan, submitPartOrder, type Team } from "./fixtures";

const VIN = "JTMHV05J604123456";

let t: TestDb;
let team: Team;
let photos: string[];

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  await setupJazan(t);
  await setBox(t, "headlamp", { l: 70, w: 40, h: 35, weight_kg: 3 });
  await setBox(t, "coil", { l: 20, w: 15, h: 10, weight_kg: 1.5 });
  await setBox(t, "brake_disc", { l: 40, w: 40, h: 15, weight_kg: 8 });
  await setBox(t, "radiator", { l: 100, w: 60, h: 30, weight_kg: 9 });
  await setBox(t, "exhaust", { l: 120, w: 25, h: 25, weight_kg: 6 }, { ship_policy: "freight" });
  await setBox(t, "sensors", { l: 33.3, w: 17.7, h: 9.9, weight_kg: 0.35 });
  await setGeneralPrice(t, team.leader.actor, "part", "headlamp", "agency", 80000);
  photos = [];
  for (let i = 0; i < 3; i++) {
    const rows = await t.run<{ id: string }>(
      team.supervisor.actor,
      "insert into public.media (bucket, path, alt, kind, uploaded_by) values ('shipping', $1, 'صورة الكرتون', 'package', $2) returning id",
      [`${team.supervisor.id}/package/${randomUUID()}.jpg`, team.supervisor.id],
    );
    photos.push(rows[0].id);
  }
}, 60_000);

afterAll(async () => {
  await t?.close();
});

/** طلب توصيل لجازان مدفوع ومطابق في مرحلة التجهيز */
async function preparedShipOrder() {
  const customer = await newCustomer(t);
  const address = await addAddress(t, customer, "jazan");
  const req = await submitPartOrder(t, customer, { items: [{ item_ref: "headlamp" }], fulfillment: "ship", city_id: "jazan", address_id: address, vin: VIN });
  await t.run(team.supervisor.actor, "select public.approve_request($1, 'full', 'hail')", [req.id]);
  await t.run(team.supervisor.actor, "select public.confirm_payment($1, 'manual_link', $2, $3)", [req.id, req.total, `pay-${req.id}`]);
  await t.run(team.supervisor.actor, "select public.transition_request($1, 'paid', 'prep')", [req.id]);
  await t.run(team.supervisor.actor, "update public.request_items set part_number = 'P-1' where request_id = $1", [req.id]);
  return { customer, req };
}

function pkg(overrides: Record<string, unknown> = {}) {
  return {
    length_cm: 70,
    width_cm: 40,
    height_cm: 35,
    weight_g: 3200,
    photo_part_media_id: photos[0],
    photo_inside_media_id: photos[1],
    photo_closed_media_id: photos[2],
    ...overrides,
  };
}

async function createShipment(requestId: string, packages: unknown[], extra: Record<string, unknown> = {}) {
  const rows = await t.run<{ id: string; status: string }>(team.supervisor.actor, "select * from public.create_shipment($1, $2::jsonb)", [
    requestId,
    JSON.stringify({ carrier_id: "test-carrier", tracking_number: `TRK-${requestId.slice(0, 8)}-${packages.length}`, packages, ...extra }),
  ]);
  return rows[0];
}

describe("الشحنة اليدوية", () => {
  it("لا تُحفظ بلا الصور الثلاث والوزن، ورقم التتبع يظهر في «طلباتي»", async () => {
    const { req, customer } = await preparedShipOrder();
    const noPhoto = await errorOf(createShipment(req.id, [pkg({ photo_inside_media_id: null })]));
    expect(noPhoto.message).toBe("package_photos_required");
    expect(noPhoto.detail).toBe("photo_inside_media_id");
    const noWeight = await errorOf(createShipment(req.id, [pkg({ weight_g: null })]));
    expect(noWeight.message).toBe("package_weight_required");
    const viewer = await errorOf(
      t.run(team.viewer.actor, "select public.create_shipment($1, $2::jsonb)", [req.id, JSON.stringify({ carrier_id: "test-carrier", tracking_number: "X", packages: [pkg()] })]),
    );
    expect(viewer.message).toBe("forbidden");

    const ship = await createShipment(req.id, [pkg()]);
    expect(ship.status).toBe("created");
    const mine = await t.run<{ tracking_number: string }>(customer.actor, "select tracking_number from public.shipments where request_id = $1", [req.id]);
    expect(mine[0].tracking_number).toMatch(/^TRK-/);
    const twice = await errorOf(createShipment(req.id, [pkg()]));
    expect(twice.message).toBe("shipment_exists");
  });

  it("استلام الناقل ينقل الطلب إلى «مع شركة الشحن»، وتعذّر ثم إعادة، والأقدم يُحفظ «متأخراً» ولا يغيّر", async () => {
    const { req } = await preparedShipOrder();
    const ship = await createShipment(req.id, [pkg()]);
    const ev = (status: string, at: string, source = "manual") =>
      t.run<{ late: boolean; status: string | null }>(team.supervisor.actor, "select * from public.record_shipment_event($1, $2, $3::timestamptz, null, null, $4)", [
        ship.id,
        status,
        at,
        source,
      ]);
    await ev("picked_up", "2026-12-16T10:00:00+03:00");
    expect((await t.query<{ stage: string }>("select stage from public.requests where id = $1", [req.id]))[0].stage).toBe("shipped");
    await ev("out_for_delivery", "2026-12-17T09:00:00+03:00");
    await ev("failed", "2026-12-17T13:00:00+03:00");
    await ev("out_for_delivery", "2026-12-18T09:00:00+03:00");
    const late = await ev("in_transit", "2026-12-17T08:00:00+03:00");
    expect(late[0].late).toBe(true);
    const state = await t.query<{ status: string; status_at: string }>("select status, status_at from public.shipments where id = $1", [ship.id]);
    expect(state[0].status).toBe("out_for_delivery");

    // حالة الناقل المجهولة تُحفظ خاماً وتنبّه
    const unknown = await t.run<{ status: string | null; raw_status: string }>(
      team.supervisor.actor,
      "select * from public.record_shipment_event($1, 'held_at_customs', now(), 'HELD', null, 'poll')",
      [ship.id],
    );
    expect(unknown[0]).toMatchObject({ status: null, raw_status: "HELD" });
    expect((await t.query<{ needs_attention: string }>("select needs_attention from public.requests where id = $1", [req.id]))[0].needs_attention).toBe(
      "shipment_unknown_status",
    );

    await ev("delivered", "2026-12-18T12:00:00+03:00");
    const done = await t.query<{ stage: string }>("select stage from public.requests where id = $1", [req.id]);
    expect(done[0].stage).toBe("delivered");
    // لا وثيقة صيانة للقطعة المشحونة
    expect(await t.query("select id from public.maintenance_documents where request_id = $1", [req.id])).toHaveLength(0);
    // الحالة النهائية لا تتغير يدوياً إلا للقائد
    const final = await errorOf(ev("in_transit", "2026-12-19T09:00:00+03:00"));
    expect(final.message).toBe("shipment_final");
  });

  it("«شُحن» بالحدث يرفض الطلب بلا مطابقة", async () => {
    const { req } = await preparedShipOrder();
    const ship = await createShipment(req.id, [pkg()]);
    await t.query("update public.request_items set matched_at = null, part_number = null where request_id = $1", [req.id]);
    const err = await errorOf(
      t.run(team.supervisor.actor, "select public.record_shipment_event($1, 'picked_up', now())", [ship.id]),
    );
    expect(err.message).toBe("condition_failed");
    expect(err.detail).toBe("matched");
  });

  it("وصول كرتون من اثنين يفتح «تحتاج تدخل» ولا يُغلق الطلب", async () => {
    const { req, customer } = await preparedShipOrder();
    const ship = await createShipment(req.id, [pkg(), pkg({ weight_g: 1500 })]);
    await t.run(team.supervisor.actor, "select public.record_shipment_event($1, 'picked_up', now())", [ship.id]);
    const check = await t.run<{ cartons_expected: number; cartons_received: number }>(
      customer.actor,
      "select * from public.arrival_check($1, 1, true, 'وصل كرتون واحد')",
      [req.id],
    );
    expect(check[0]).toMatchObject({ cartons_expected: 2, cartons_received: 1 });
    const row = await t.query<{ stage: string; needs_attention: string }>("select stage, needs_attention from public.requests where id = $1", [req.id]);
    expect(row[0]).toEqual({ stage: "shipped", needs_attention: "arrival_incomplete" });
  });
});

describe("تفعيل المدن", () => {
  it("لا تُفعّل مدينة بلا منطقة رسوم ورمز ناقل وموعد استلام", async () => {
    const err = await errorOf(t.run(team.leader.actor, "select public.set_city_active('tabuk', true)"));
    expect(err.message).toBe("city_not_ready");
    const sup = await errorOf(t.run(team.supervisor.actor, "select public.set_city_active('jazan', false)"));
    expect(sup.message).toBe("forbidden");
    await t.run(team.leader.actor, "update public.cities set fee_zone_id = 'z-south', carrier_codes = '{\"test-carrier\": \"TBK\"}' where id = 'tabuk'");
    const ok = await t.run<{ active: boolean }>(team.leader.actor, "select active from public.set_city_active('tabuk', true)");
    expect(ok[0].active).toBe(true);
  });
});

describe("تطابق رسوم الشحن بين SQL وTS", () => {
  async function tsInputs() {
    const types = await t.query<ShippingPartType & { default_box: ShippingPartType["default_box"] }>(
      "select key, name, default_box, ship_policy, separate_carton, carrier_approval_required, vin_exempt from public.part_types where published",
    );
    const rates = await t.query<ShippingRate>("select fee_zone_id, lane, max_weight_kg::float8 as max_weight_kg, fee, null::text as effective_from from public.shipping_rates");
    const zones = await t.query<{ id: string; name: string }>("select id, name from public.fee_zones");
    const settings = await t.query<{ key: string; value: unknown }>("select key, value from public.settings");
    const s = Object.fromEntries(settings.map((r) => [r.key, r.value])) as Record<string, unknown>;
    return {
      types,
      rates,
      zones,
      settings: {
        city_delivery_enabled: s.city_delivery_enabled as boolean,
        volumetric_divisor: s.volumetric_divisor as number,
        weight_rounding_kg: s.weight_rounding_kg as number,
        max_parcel_kg: s.max_parcel_kg as number,
        free_shipping_threshold: s.free_shipping_threshold as number | null,
      },
    };
  }

  async function compare(items: { item_ref: string; quantity: number; item_type?: string }[], cityId: string, subtotal: number | null = null) {
    const at = new Date().toISOString();
    const sql = await t.query<{ q: Record<string, unknown> }>("select public._shipping_quote($1::jsonb, $2, $3, $4::timestamptz) as q", [
      JSON.stringify(items),
      cityId,
      subtotal,
      at,
    ]);
    const inputs = await tsInputs();
    const city = (await t.query<{ id: string; name_ar: string; active: boolean; fee_zone_id: string | null }>(
      "select id, name_ar, active, fee_zone_id from public.cities where id = $1",
      [cityId],
    ))[0];
    const ts = shippingQuote({
      items,
      partTypes: inputs.types,
      city: city ?? null,
      zones: inputs.zones,
      tiers: inputs.rates,
      settings: inputs.settings,
      items_subtotal: subtotal,
      at,
    });
    const q = sql[0].q as { status: string; fee: number | null; reason: string | null; basis: unknown; blocked_items: unknown[] };
    expect({ status: q.status, fee: q.fee, reason: q.reason }).toEqual({ status: ts.status, fee: ts.fee, reason: ts.reason });
    expect(q.basis).toEqual(ts.basis);
    expect(q.blocked_items).toEqual(ts.blocked_items);
    return q;
  }

  it("كرتون واحد، وسلة مجمّعة، وتقسيم فوق 30 كجم، وكرتون مستقل", async () => {
    expect((await compare([{ item_ref: "headlamp", quantity: 1 }], "jazan")).fee).toBe(5000);
    expect((await compare([{ item_ref: "headlamp", quantity: 1 }, { item_ref: "coil", quantity: 2 }], "jazan")).fee).toBe(7000);
    // شمعتان: 39.2 كجم مجمّعة ← طردان 20 + 20
    expect((await compare([{ item_ref: "headlamp", quantity: 2 }], "jazan")).fee).toBe(10000);
    expect((await compare([{ item_ref: "headlamp", quantity: 1 }, { item_ref: "brake_disc", quantity: 1 }], "jazan")).fee).toBe(8500);
    await compare([{ item_ref: "sensors", quantity: 7 }, { item_ref: "coil", quantity: 3 }, { item_ref: "headlamp", quantity: 3 }], "jazan");
  });

  it("نقل المدن: قطعة فوق الحد أو نوع freight، وحد الشحن المجاني، وبلا شريحة", async () => {
    const heavy = await compare([{ item_ref: "radiator", quantity: 1 }], "jazan");
    expect(heavy.basis).toMatchObject({ lane: "freight" });
    expect(heavy.fee).toBe(20000);
    expect((await compare([{ item_ref: "exhaust", quantity: 1 }, { item_ref: "coil", quantity: 1 }], "jazan")).basis).toMatchObject({ lane: "freight" });

    await t.exec("update public.settings set value = '100000' where key = 'free_shipping_threshold'");
    try {
      const free = await compare([{ item_ref: "headlamp", quantity: 1 }], "jazan", 150000);
      expect(free).toMatchObject({ status: "ok", fee: 0 });
      await compare([{ item_ref: "headlamp", quantity: 1 }], "jazan", 50000);
    } finally {
      await t.exec("update public.settings set value = 'null' where key = 'free_shipping_threshold'");
    }

    await t.exec(`
      insert into public.fee_zones (id, name) values ('z-empty', 'منطقة بلا شرائح') on conflict do nothing;
      update public.cities set fee_zone_id = 'z-empty', carrier_codes = '{"test-carrier": "ABH"}' where id = 'abha';
      update public.cities set active = true where id = 'abha';
    `);
    expect((await compare([{ item_ref: "headlamp", quantity: 1 }], "abha")).reason).toBe("no_rate");
    expect((await compare([{ item_ref: "radiator", quantity: 1 }], "abha")).reason).toBe("freight_quote");
  });

  it("المنع بترتيبه: المركز فقط، وغير القطع، وموافقة الناقل، وبلا كرتون، ومدينة غير مفعّلة أو مجهولة، ولا بنود", async () => {
    expect((await compare([{ item_ref: "tail_lamp", quantity: 1 }, { item_ref: "battery", quantity: 1 }], "jazan")).reason).toBe("centre_only");
    expect((await compare([{ item_ref: "front_shocks", quantity: 1 }], "jazan")).reason).toBe("carrier_approval");
    expect((await compare([{ item_ref: "key-x", quantity: 1, item_type: "key_set" }], "jazan")).reason).toBe("not_shippable");
    expect((await compare([{ item_ref: "no_such", quantity: 1 }], "jazan")).reason).toBe("unknown_part");
    expect((await compare([{ item_ref: "headlamp", quantity: 1 }], "tabuk_x")).reason).toBe("city_unknown");
    expect((await compare([{ item_ref: "headlamp", quantity: 1 }], "dammam")).reason).toBe("city_inactive");
    expect((await compare([{ item_ref: "headlamp", quantity: 0 }], "jazan")).reason).toBe("empty");
  });
});
