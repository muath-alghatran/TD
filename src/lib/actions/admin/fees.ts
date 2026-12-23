"use server";
/**
 * Server Actions صفحة رسوم الشحن (برومت v3.0 §5.4، والملحق أ 4 و16) — للقائد وحده بتطبيق التحقق. الترتيب
 * (خطة §8): تحقق zod، ثم requireLeader، ثم كتابة على الجدول بسياسات RLS (صلاحية fees لمناطق الرسوم
 * وشرائحها، وأعمدة الشحن في part_types للقائد وحده بمحفّزها) — فنداء مباشر بحساب مشرف يُرفض في القاعدة
 * أيضاً. بعد كل كتابة revalidateContent بوسمي الشحن والأسعار (والمحتوى حين تتغير أعمدة القطعة)، فيتحدث
 * الموقع بلا نشر. الأخطاء نصوص عربية من dbErrorText.
 */
import { randomBytes } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { TAGS, type DataTag } from "@/lib/data/tags";
import { contentTagsFor } from "@/lib/db/content/tables";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { DbError, eq } from "@/lib/db/exec/types";
import { revalidateContent } from "@/lib/db/revalidate";
import { requireLeader } from "@/lib/db/session";
import { firstFeeIssue, partShippingSchema, rateDeleteSchema, rateSaveSchema, zoneDeleteSchema, zoneSaveSchema } from "@/lib/validation/admin/fees";

export interface FeeActionFailure {
  ok: false;
  error: string;
  code: string;
  field?: string | null;
}

export type FeeActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | FeeActionFailure;

function invalid(error: import("zod").ZodError): FeeActionFailure {
  const issue = firstFeeIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): FeeActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (e.code !== "42501" && e.code !== "22023" && e.code !== "PT401" && e.code !== "23505" && e.code !== "23514") {
    console.error(`[admin:fees] ${scope}`, e.code, String(e.dbMessage));
  }
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

async function refreshSite(tags: readonly DataTag[]): Promise<void> {
  try {
    await revalidateContent([...new Set<DataTag>([TAGS.shipping, TAGS.prices, ...tags])]);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[admin:fees] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
  }
}

/** معرّف منطقة جديدة: «zone-» وستة محارف عشوائية (المعرّف نفسه لا يراه أحد) */
function newZoneId(): string {
  return `zone-${randomBytes(3).toString("hex")}`;
}

/** منطقة رسوم: تُنشأ باسم، أو تُعاد تسميتها بمعرّفها */
export async function saveZoneAction(input: unknown): Promise<FeeActionResult<{ zone_id: string }>> {
  const parsed = zoneSaveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    if (data.id) {
      const rows = await db.update("fee_zones", { name: data.name }, [eq("id", data.id)]);
      if (rows.length === 0) throw new DbError("not_found", "PT404", "fee_zone");
      await refreshSite([]);
      return { ok: true, zone_id: data.id };
    }
    const last = await db.select("fee_zones", { columns: ["sort"], order: [{ column: "sort", ascending: false }], limit: 1 });
    const id = newZoneId();
    await db.insert("fee_zones", { id, name: data.name, sort: (last[0]?.sort ?? 0) + 1 });
    await refreshSite([]);
    return { ok: true, zone_id: id };
  } catch (error) {
    return failure("save_zone", error);
  }
}

/** حذف منطقة: يُرفض إن كانت مدن مربوطة بها (تُنقل أولاً من صفحة المدن). شرائحها تُحذف معها */
export async function deleteZoneAction(input: unknown): Promise<FeeActionResult<{ rates: number }>> {
  const parsed = zoneDeleteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const cities = await db.count("cities", [eq("fee_zone_id", parsed.data.id)]);
    if (cities > 0) {
      return { ok: false, error: `المنطقة مربوطة بـ${cities} مدينة. انقلها لمنطقة ثانية من صفحة المدن وبعدين احذف.`, code: "zone_in_use" };
    }
    const rates = await db.count("shipping_rates", [eq("fee_zone_id", parsed.data.id)]);
    const removed = await db.delete("fee_zones", [eq("id", parsed.data.id)]);
    if (removed === 0) throw new DbError("not_found", "PT404", "fee_zone");
    await refreshSite([]);
    return { ok: true, rates };
  } catch (error) {
    return failure("delete_zone", error);
  }
}

/** شريحة وزن: تُضاف أو يُعدَّل رسمها وحدها. الحد الأعلى لا يتكرر في المنطقة والمسار */
export async function saveRateAction(input: unknown): Promise<FeeActionResult<{ rate_id: string }>> {
  const parsed = rateSaveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const zone = await db.selectOne("fee_zones", { columns: ["id"], filters: [eq("id", data.fee_zone_id)] });
    if (!zone) throw new DbError("not_found", "PT404", "fee_zone");
    const same = await db.select("shipping_rates", {
      columns: ["id", "max_weight_kg", "effective_from"],
      filters: [eq("fee_zone_id", data.fee_zone_id), eq("lane", data.lane)],
    });
    if (same.some((r) => Number(r.max_weight_kg) === data.max_weight_kg && r.effective_from === null && r.id !== data.id)) {
      return { ok: false, error: `فيه شريحة بنفس الحد (${data.max_weight_kg} كجم) في هذا المسار. عدّل رسمها بدل ما تكررها.`, code: "rate_exists", field: "max_weight_kg" };
    }
    if (data.id) {
      const rows = await db.update("shipping_rates", { lane: data.lane, max_weight_kg: data.max_weight_kg, fee: data.fee, updated_at: new Date().toISOString() }, [
        eq("id", data.id),
        eq("fee_zone_id", data.fee_zone_id),
      ]);
      if (rows.length === 0) throw new DbError("not_found", "PT404", "shipping_rate");
      await refreshSite([]);
      return { ok: true, rate_id: rows[0].id };
    }
    const [row] = await db.insert("shipping_rates", { fee_zone_id: data.fee_zone_id, lane: data.lane, max_weight_kg: data.max_weight_kg, fee: data.fee });
    await refreshSite([]);
    return { ok: true, rate_id: row.id };
  } catch (error) {
    return failure("save_rate", error);
  }
}

export async function deleteRateAction(input: unknown): Promise<FeeActionResult> {
  const parsed = rateDeleteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const removed = await db.delete("shipping_rates", [eq("id", parsed.data.id)]);
    if (removed === 0) throw new DbError("not_found", "PT404", "shipping_rate");
    await refreshSite([]);
    return { ok: true };
  } catch (error) {
    return failure("delete_rate", error);
  }
}

/** أعلام الشحن والكرتون الافتراضي لنوع قطعة (للقائد وحده في القاعدة بمحفّز part_types_guard) */
export async function savePartShippingAction(input: unknown): Promise<FeeActionResult<{ key: string }>> {
  const parsed = partShippingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const rows = await db.update(
      "part_types",
      {
        ship_policy: data.ship_policy,
        separate_carton: data.separate_carton,
        carrier_approval_required: data.carrier_approval_required,
        default_box: data.default_box,
      },
      [eq("key", data.key)],
    );
    if (rows.length === 0) throw new DbError("not_found", "PT404", "part_type");
    await refreshSite(contentTagsFor(["part_types"]));
    return { ok: true, key: data.key };
  } catch (error) {
    return failure("save_part_shipping", error);
  }
}
