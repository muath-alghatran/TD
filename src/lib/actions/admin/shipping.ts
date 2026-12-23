"use server";
/**
 * Server Actions قسم الشحن (برومت v3.0 §5.5). الترتيب في كل نداء (خطة v3.0 §8): تحقق zod، ثم الجلسة
 * والصلاحية في الخادم (ship للشحنات والمخزون والإرجاع، والقائد للناقلين والموردين والمخزون الجديد
 * والتكلفة، وfees للمدن والمصادر والأيام)، ثم دالة القاعدة التي تتحقق بنفسها وRLS على الجداول. نداء
 * مباشر بلا الصلاحية يُرفض في الطبقتين. المدن والناقلون والمصادر تمس الموقع (الرسوم والوعد) فيتبعها
 * revalidateContent بوسم الشحن. الأخطاء نصوص عربية من dbErrorText.
 */
import { unstable_rethrow } from "next/navigation";
import { TAGS } from "@/lib/data/tags";
import { readCard } from "@/lib/db/admin/shipping";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { eq, DbError, type Executor } from "@/lib/db/exec/types";
import { revalidateContent } from "@/lib/db/revalidate";
import { requireLeader, requireStaff } from "@/lib/db/session";
import type { CarriersRow, CitiesRow, ReturnProgressInput } from "@/lib/db/types";
import { HOUR_MS } from "@/lib/domain/working-hours";
import {
  adjustInventorySchema,
  arrivalCheckSchema,
  carrierPickupSchema,
  carrierSchema,
  citySchema,
  cityLaneSchema,
  claimSchema,
  clearAttentionSchema,
  createShipmentSchema,
  declaredValueIssue,
  deletePickupSchema,
  firstShippingIssue,
  inventoryItemSchema,
  originSchema,
  receiveInventorySchema,
  recordEventSchema,
  returnDecideSchema,
  returnProgressSchema,
  returnRefundSchema,
  setCityActiveSchema,
  shipmentRefSchema,
  supplierSchema,
  updateShipmentSchema,
} from "@/lib/validation/admin/shipping";

export interface ShippingActionFailure {
  ok: false;
  /** نص عربي يُعرض كما هو */
  error: string;
  /** رسالة القاعدة الثابتة (forbidden، shipment_final …) أو invalid_entry */
  code: string;
  field?: string | null;
}
export type ShippingActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | ShippingActionFailure;

function invalid(error: import("zod").ZodError): ShippingActionFailure {
  const issue = firstShippingIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): ShippingActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (e.code !== "42501" && e.code !== "22023" && e.code !== "PT401" && e.code !== "PT404" && e.code !== "P0001") {
    console.error(`[admin:shipping] ${scope}`, e.code, String(e.dbMessage));
  }
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

async function refreshSite(): Promise<void> {
  try {
    await revalidateContent([TAGS.shipping]);
  } catch (error) {
    unstable_rethrow(error);
    // الكتابة تمت: الموقع يتجدد خلال 60 ثانية حتى لو تعذّر التحديث الفوري
    console.error("[admin:shipping] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
  }
}

const staffShip = () => requireStaff("ship", { onFail: "throw" });

async function orderIdByCode(db: Executor, ref: string): Promise<string> {
  const code = ref.trim().toUpperCase();
  const row = await db.selectOne("requests", { columns: ["id"], filters: [eq("code", code)] });
  if (!row) throw new DbError("not_found", "PT404", "request");
  return row.id;
}

/* ───────────── الشحنات ───────────── */

/** «أنشئ الشحنة» يدوياً: الكراتين بالوزن والصور الثلاث، والقيمة المصرّحة لا تتجاوز حد الناقل */
export async function createShipmentAction(input: unknown): Promise<ShippingActionResult<{ shipment_id: string }>> {
  const parsed = createShipmentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await staffShip();
    const requestId = await orderIdByCode(db, data.order);
    if (data.carrier_id) {
      const carrier = await db.selectOne("carriers", { columns: ["id", "card"], filters: [eq("id", data.carrier_id)] });
      if (!carrier) throw new DbError("unknown_carrier", "22023");
      const issue = declaredValueIssue(data.declared_value, readCard(carrier.card).liability_limit);
      if (issue) return { ok: false, error: issue, code: "declared_over_limit", field: "declared_value" };
    }
    const row = await db.rpc("create_shipment", {
      p_request: requestId,
      p_shipment: {
        kind: data.kind,
        origin_id: data.origin_id ?? undefined,
        carrier_id: data.carrier_id ?? undefined,
        carrier_name: data.carrier_id ? undefined : (data.carrier_name ?? undefined),
        lane: data.lane,
        tracking_number: data.tracking_number ?? undefined,
        tracking_url: data.tracking_url ?? undefined,
        transport_doc_no: data.transport_doc_no ?? undefined,
        freight_office: data.freight_office ?? undefined,
        declared_value: data.declared_value ?? undefined,
        expected_at: data.expected_at ?? undefined,
        packages: data.packages.map((p) => ({
          box_label: p.box_label ?? undefined,
          length_cm: p.length_cm ?? undefined,
          width_cm: p.width_cm ?? undefined,
          height_cm: p.height_cm ?? undefined,
          weight_g: p.weight_g,
          photo_part_media_id: p.photo_part_media_id,
          photo_inside_media_id: p.photo_inside_media_id,
          photo_closed_media_id: p.photo_closed_media_id,
        })),
      },
    } as never);
    return { ok: true, shipment_id: row.id };
  } catch (error) {
    return failure("create_shipment", error);
  }
}

/** حدث يدوي: «تعذّر التسليم» ثم «خرجت للتوصيل»، والأقدم يُحفظ «متأخر». القائد وحده يفرض حالة نهائية */
export async function recordEventAction(input: unknown): Promise<ShippingActionResult<{ late: boolean; status: string | null }>> {
  const parsed = recordEventSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = data.force ? await requireLeader({ onFail: "throw" }) : await staffShip();
    const row = await db.rpc("record_shipment_event", {
      p_shipment: data.shipment_id,
      p_status: data.status,
      p_at: data.at,
      p_raw_status: data.raw_status ?? null,
      p_location: data.location ?? null,
      p_source: "manual",
      p_external_event_id: null,
      p_force: data.force,
    });
    return { ok: true, late: row.late, status: row.status };
  } catch (error) {
    return failure("record_shipment_event", error);
  }
}

/** «راجعت التتبع»: يسجّل آخر مراجعة فيخرج من طابور اليوم */
export async function markCheckedAction(input: unknown): Promise<ShippingActionResult<{ last_checked_at: string }>> {
  const parsed = shipmentRefSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staffShip();
    const at = new Date().toISOString();
    const rows = await db.update("shipments", { last_checked_at: at }, [eq("id", parsed.data.shipment_id)]);
    if (!rows.length) throw new DbError("not_found", "PT404", "shipment");
    return { ok: true, last_checked_at: at };
  } catch (error) {
    return failure("mark_checked", error);
  }
}

/** تعديل رقم التتبع ورابطه وموعد الوصول المتوقع */
export async function updateShipmentAction(input: unknown): Promise<ShippingActionResult> {
  const parsed = updateShipmentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staffShip();
    const patch: Record<string, string | null> = {};
    if (d.tracking_number !== undefined) patch.tracking_number = d.tracking_number || null;
    if (d.tracking_url !== undefined) patch.tracking_url = d.tracking_url || null;
    if (d.expected_at !== undefined) patch.expected_at = d.expected_at ?? null;
    if (d.freight_office !== undefined) patch.freight_office = d.freight_office || null;
    if (d.transport_doc_no !== undefined) patch.transport_doc_no = d.transport_doc_no || null;
    const rows = await db.update("shipments", patch, [eq("id", d.shipment_id)]);
    if (!rows.length) throw new DbError("not_found", "PT404", "shipment");
    return { ok: true };
  } catch (error) {
    return failure("update_shipment", error);
  }
}

/* ───────────── «وصلت سليمة؟» وتحتاج تدخل ───────────── */

/** تسجيل الموظف نيابة عن العميل (اتصل أو راسل): الناقص أو التالف يفتح «تحتاج تدخل» ولا يُغلق الطلب */
export async function arrivalCheckAction(input: unknown): Promise<ShippingActionResult<{ expected: number; received: number }>> {
  const parsed = arrivalCheckSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staffShip();
    const row = await db.rpc("arrival_check", {
      p_request: await orderIdByCode(db, d.order),
      p_cartons_received: d.cartons_received,
      p_ok: d.ok,
      p_note: d.note ?? null,
    });
    return { ok: true, expected: row.cartons_expected, received: row.cartons_received };
  } catch (error) {
    return failure("arrival_check", error);
  }
}

/** «تم التدخل»: يمسح علامة «تحتاج تدخل» بعد إعادة الشحن أو الاسترداد من صفحة الطلب */
export async function clearAttentionAction(input: unknown): Promise<ShippingActionResult> {
  const parsed = clearAttentionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staffShip();
    const rows = await db.update("requests", { needs_attention: null }, [eq("code", parsed.data.order.trim().toUpperCase())]);
    if (!rows.length) throw new DbError("forbidden", "42501", "needs_attention");
    return { ok: true };
  } catch (error) {
    return failure("clear_attention", error);
  }
}

/* ───────────── الإرجاع والمطالبة ───────────── */

export async function returnProgressAction(input: unknown): Promise<ShippingActionResult<{ status: string }>> {
  const parsed = returnProgressSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staffShip();
    const data: ReturnProgressInput = {};
    if (d.status) data.status = d.status;
    if (d.shipping_borne_by) data.shipping_borne_by = d.shipping_borne_by;
    if (d.inspection_result) data.inspection_result = d.inspection_result;
    if (d.part_fate !== undefined) data.part_fate = d.part_fate ?? null;
    const row = await db.rpc("return_progress", { p_return: d.return_id, p_data: data });
    return { ok: true, status: row.status };
  } catch (error) {
    return failure("return_progress", error);
  }
}

/**
 * قرار الإرجاع: «وافق» أو «ارفض» من «بانتظار القرار»، أو «أغلق بلا استرداد» بعد الموافقة. بصلاحية الاعتماد،
 * والقاعدة ترفض غير القائد إن حدّد من يتحمل شحن العدول.
 */
export async function returnDecideAction(input: unknown): Promise<ShippingActionResult<{ status: string }>> {
  const parsed = returnDecideSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireStaff("approve", { onFail: "throw" });
    const row = await db.rpc("return_decide", {
      p_return: d.return_id,
      p_decision: d.decision,
      p_note: d.note || null,
      p_shipping_borne_by: d.shipping_borne_by ?? null,
    });
    return { ok: true, status: row.status };
  } catch (error) {
    return failure("return_decide", error);
  }
}

/**
 * «سجّل الاسترداد» لإرجاع: بصلاحية الاسترداد بعد الفحص. العدول والتعويض بلا إرجاع والمرفوضة بالفحص للقائد
 * وحده، والقاعدة هي التي ترفض (leader_only) فلا يكفي إخفاء الزر.
 */
export async function returnRefundAction(input: unknown): Promise<ShippingActionResult<{ status: string; refund_amount: number | null }>> {
  const parsed = returnRefundSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireStaff("refund", { onFail: "throw" });
    const row = await db.rpc("return_refund", {
      p_return: d.return_id,
      p_amount: d.amount,
      p_method: d.method,
      p_reference: d.method === "manual_link" ? (d.reference ?? null) : null,
      p_shipping_borne_by: d.shipping_borne_by ?? null,
    });
    return { ok: true, status: row.status, refund_amount: row.refund_amount };
  } catch (error) {
    return failure("return_refund", error);
  }
}

/** فتح مطالبة أو تحديثها. مهلتها من بطاقة الناقل (فارغة حتى يعبّيها المالك فتُفتح بلا موعد) */
export async function claimSaveAction(input: unknown): Promise<ShippingActionResult<{ claim_id: string; deadline_at: string | null }>> {
  const parsed = claimSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await staffShip();
    let deadline = d.deadline_at ?? null;
    if (!d.claim_id && d.shipment_id && d.kind && !deadline) {
      const ship = await db.selectOne("shipments", { columns: ["carrier_id"], filters: [eq("id", d.shipment_id)] });
      const carrier = ship?.carrier_id ? await db.selectOne("carriers", { columns: ["card"], filters: [eq("id", ship.carrier_id)] }) : null;
      const card = readCard(carrier?.card);
      const days = d.kind === "damage" ? card.claim_days_damage : card.claim_days_loss;
      if (days != null) deadline = new Date(Date.now() + days * 24 * HOUR_MS).toISOString();
    }
    const row = await db.rpc("carrier_claim_save", {
      p_claim: d.claim_id ?? null,
      p_shipment: d.shipment_id ?? null,
      p_data: {
        ...(d.kind ? { kind: d.kind } : {}),
        ...(d.return_id ? { return_id: d.return_id } : {}),
        ...(d.status ? { status: d.status } : {}),
        ...(d.claimed_amount !== undefined ? { claimed_amount: d.claimed_amount } : {}),
        ...(d.recovered_amount !== undefined ? { recovered_amount: d.recovered_amount } : {}),
        ...(deadline ? { deadline_at: deadline } : {}),
        ...(d.note !== undefined ? { note: d.note } : {}),
      },
    });
    return { ok: true, claim_id: row.id, deadline_at: row.deadline_at };
  } catch (error) {
    return failure("carrier_claim_save", error);
  }
}

/* ───────────── المخزون ───────────── */

export async function receiveInventoryAction(input: unknown): Promise<ShippingActionResult<{ lines: number }>> {
  const parsed = receiveInventorySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staffShip();
    const lines = await db.rpc("inventory_receive", { p_lines: parsed.data.lines, p_shipment: parsed.data.shipment_id ?? null });
    return { ok: true, lines: Number(lines) };
  } catch (error) {
    return failure("inventory_receive", error);
  }
}

export async function adjustInventoryAction(input: unknown): Promise<ShippingActionResult<{ qty_hail: number }>> {
  const parsed = adjustInventorySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await staffShip();
    const row = await db.rpc("inventory_adjust", { p_inventory: parsed.data.inventory_id, p_qty: parsed.data.qty });
    return { ok: true, qty_hail: row.qty_hail };
  } catch (error) {
    return failure("inventory_adjust", error);
  }
}

/** صنف جديد أو تعديله (والتكلفة) — للقائد وحده. الكميات تتغير بالاستلام والجرد لا من هنا */
export async function saveInventoryItemAction(input: unknown): Promise<ShippingActionResult<{ inventory_id: string }>> {
  const parsed = inventoryItemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db, staff } = await requireLeader({ onFail: "throw" });
    const fields = {
      sku: d.sku,
      name: d.name,
      part_key: d.part_key || null,
      grade: d.grade || null,
      supplier_code: d.supplier_code || null,
      available: d.available,
    };
    let id = d.inventory_id ?? null;
    if (id) {
      const rows = await db.update("inventory", fields, [eq("id", id)]);
      if (!rows.length) throw new DbError("not_found", "PT404", "inventory");
    } else {
      const [row] = await db.insert("inventory", { ...fields, qty_hail: 0, qty_reserved: 0 });
      id = row.id;
    }
    if (d.cost !== undefined && d.cost !== null) {
      await db.upsert("inventory_costs", [{ inventory_id: id, cost: d.cost, updated_by: staff.id }], "inventory_id");
    }
    return { ok: true, inventory_id: id };
  } catch (error) {
    return failure("save_inventory_item", error);
  }
}

/* ───────────── المدن والناقلون ───────────── */

function citySlug(row: CitiesRow | undefined): string {
  return row?.id ?? "";
}

/** مدينة جديدة أو تعديل بياناتها (التفعيل بدالته: set_city_active). الصلاحية fees وتحرسها RLS */
export async function saveCityAction(input: unknown): Promise<ShippingActionResult<{ city_id: string }>> {
  const parsed = citySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireStaff("fees", { onFail: "throw" });
    const existing = await db.selectOne("cities", { columns: ["id", "active"], filters: [eq("id", d.id)] });
    const fields = {
      name_ar: d.name_ar,
      name_en: d.name_en || null,
      region: d.region || null,
      kind: d.kind,
      is_remote: d.is_remote,
      fee_zone_id: d.fee_zone_id || null,
      carrier_codes: d.carrier_codes,
      delivery_method: d.delivery_method,
    };
    if (existing) {
      const rows = await db.update("cities", fields, [eq("id", d.id)]);
      if (!rows.length) throw new DbError("forbidden", "42501", "fees");
    } else {
      await db.insert("cities", { id: d.id, ...fields, active: false });
    }
    await refreshSite();
    return { ok: true, city_id: citySlug({ id: d.id } as CitiesRow) };
  } catch (error) {
    return failure("save_city", error);
  }
}

/** التفعيل يرفض بلا منطقة رسوم ورمز ناقل وموعد استلام (city_not_ready) */
export async function setCityActiveAction(input: unknown): Promise<ShippingActionResult<{ active: boolean }>> {
  const parsed = setCityActiveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("fees", { onFail: "throw" });
    const row = await db.rpc("set_city_active", { p_city: parsed.data.city_id, p_active: parsed.data.active });
    await refreshSite();
    return { ok: true, active: row.active };
  } catch (error) {
    return failure("set_city_active", error);
  }
}

/** أيام الشحن لمدينة من مصدر */
export async function saveCityLaneAction(input: unknown): Promise<ShippingActionResult> {
  const parsed = cityLaneSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("fees", { onFail: "throw" });
    await db.upsert("city_lanes", [parsed.data], "city_id,origin_id");
    await refreshSite();
    return { ok: true };
  } catch (error) {
    return failure("save_city_lane", error);
  }
}

/** ناقل وبطاقته (الملحق ب 6.6): للقائد وحده، والحقل الفارغ يبقى فارغاً */
export async function saveCarrierAction(input: unknown): Promise<ShippingActionResult<{ carrier_id: string }>> {
  const parsed = carrierSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const card: Record<string, number | boolean> = {};
    for (const [k, v] of Object.entries(d.card)) if (v !== null && v !== undefined) card[k] = v;
    const row: Partial<CarriersRow> = {
      id: d.id,
      name: d.name,
      kind: d.kind,
      active: d.active,
      volumetric_divisor: d.volumetric_divisor ?? null,
      tracking_url_template: d.tracking_url_template || null,
      card,
    };
    await db.upsert("carriers", [row], "id");
    await refreshSite();
    return { ok: true, carrier_id: d.id };
  } catch (error) {
    return failure("save_carrier", error);
  }
}

export async function saveCarrierPickupAction(input: unknown): Promise<ShippingActionResult> {
  const parsed = carrierPickupSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await db.upsert("carrier_pickups", [parsed.data], "carrier_id,origin_id");
    await refreshSite();
    return { ok: true };
  } catch (error) {
    return failure("save_carrier_pickup", error);
  }
}

export async function deleteCarrierPickupAction(input: unknown): Promise<ShippingActionResult> {
  const parsed = deletePickupSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await db.delete("carrier_pickups", [eq("carrier_id", parsed.data.carrier_id), eq("origin_id", parsed.data.origin_id)]);
    await refreshSite();
    return { ok: true };
  } catch (error) {
    return failure("delete_carrier_pickup", error);
  }
}

export async function saveSupplierAction(input: unknown): Promise<ShippingActionResult> {
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await db.upsert("suppliers", [{ code: d.code, name: d.name, return_terms: d.return_terms || null, warranty_terms: d.warranty_terms || null }], "code");
    return { ok: true };
  } catch (error) {
    return failure("save_supplier", error);
  }
}

/** مصدر الشحن (حائل والرياض): اسمه وجواله وعنوانه المختصر */
export async function saveOriginAction(input: unknown): Promise<ShippingActionResult> {
  const parsed = originSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  try {
    const { db } = await requireStaff("fees", { onFail: "throw" });
    const rows = await db.update("origins", { name: d.name, phone: d.phone || null, short_address: d.short_address || null }, [eq("id", d.id)]);
    if (!rows.length) throw new DbError("not_found", "PT404", "origin");
    await refreshSite();
    return { ok: true };
  } catch (error) {
    return failure("save_origin", error);
  }
}
