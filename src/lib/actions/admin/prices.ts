"use server";
/**
 * Server Actions شاشات الأسعار (برومت v3.0 §5.4، والقرارات 3 و5 و13) — للقائد وحده. الترتيب في كل نداء
 * (خطة v3.0 §8): تحقق zod، ثم الجلسة (requireLeader: القائد بتطبيق التحقق، وغيره يُرفض هنا قبل القاعدة)،
 * ثم دالة القاعدة — وهي تتحقق مرة ثانية بنفسها (has_permission في set_price وأخواتها، وRLS على الجداول)،
 * فنداء مباشر من حساب مشرف يُرفض في الطبقتين. بعد كل كتابة تمس الموقع revalidateContent بوسم الأسعار،
 * فيتحدث السعر عند العميل خلال ثوانٍ بلا نشر. الأخطاء نصوص عربية قصيرة من dbErrorText.
 * لا تمس الأسعار طلباً معتمداً: القاعدة تثبّت سعر كل بند عند الاعتماد (price_locked_at).
 */
import { unstable_rethrow } from "next/navigation";
import { TAGS, type DataTag } from "@/lib/data/tags";
import { priceRequestsVersionOf } from "@/lib/db/admin/prices";
import { contentTagsFor } from "@/lib/db/content/tables";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { revalidateContent } from "@/lib/db/revalidate";
import { requireLeader } from "@/lib/db/session";
import type { PriceScope, TowBand } from "@/lib/db/types";
import {
  firstPriceIssue,
  resolvePriceRequestSchema,
  setCostSchema,
  setModelPriceSchema,
  setPriceSchema,
  setTowBandsSchema,
  setWarrantySchema,
} from "@/lib/validation/admin/prices";

export interface PriceActionFailure {
  ok: false;
  /** نص عربي يُعرض كما هو */
  error: string;
  /** رسالة القاعدة الثابتة (forbidden، leader_only، unknown_item …) أو invalid_entry */
  code: string;
  /** الحقل الذي فيه الخطأ إن عُرف */
  field?: string | null;
}

export type PriceActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | PriceActionFailure;

/** القيم المحفوظة بعد الكتابة */
export interface SavedPrice {
  id: string;
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
  updated_at: string;
}

function invalid(error: import("zod").ZodError): PriceActionFailure {
  const issue = firstPriceIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): PriceActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  // المنع والقيم الخاطئة متوقعة، وغيرها عيب يُسجَّل (بلا قيم)
  if (e.code !== "42501" && e.code !== "22023" && e.code !== "PT401" && e.code !== "PT404") {
    console.error(`[admin:prices] ${scope}`, e.code, String(e.dbMessage));
  }
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

async function refreshSite(tags: readonly DataTag[]): Promise<void> {
  try {
    await revalidateContent(tags);
  } catch (error) {
    unstable_rethrow(error);
    // الكتابة تمت: الموقع يتجدد خلال 60 ثانية حتى لو تعذّر التحديث الفوري
    console.error("[admin:prices] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
  }
}

/** سعر واحد (عام أو مخصص لجيل): الحقل الموجود يُكتب، وnull يمسحه، والغائب لا يتغير */
export async function setPriceAction(input: unknown): Promise<PriceActionResult<{ saved: SavedPrice }>> {
  const parsed = setPriceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const row = await db.rpc("set_price", {
      p_item_type: data.item_type,
      p_item_ref: data.item_ref,
      p_grade: data.grade,
      p_generation_id: data.generation_id,
      p_values: data.values,
    });
    await refreshSite([TAGS.prices]);
    return { ok: true, saved: { id: row.id, price: row.price, warranty_months: row.warranty_months, available: row.available, updated_at: row.updated_at } };
  } catch (error) {
    return failure("set_price", error);
  }
}

/** «طبّق على كل أجيال الموديل»: السعر نفسه لكل أجيال موديل واحد، كلها أو لا شيء */
export async function setModelPriceAction(input: unknown): Promise<PriceActionResult<{ generations: number }>> {
  const parsed = setModelPriceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const generations = await db.rpc("set_model_price", {
      p_item_type: data.item_type,
      p_item_ref: data.item_ref,
      p_grade: data.grade,
      p_vehicle_slug: data.vehicle_slug,
      p_values: data.values,
    });
    await refreshSite([TAGS.prices]);
    return { ok: true, generations: Number(generations) };
  } catch (error) {
    return failure("set_model_price", error);
  }
}

/** سعر الشراء لصف سعر (null يمسحه) — جدوله المستقل للقائد وحده، ولا يصل الموقع فلا تحديث له */
export async function setCostAction(input: unknown): Promise<PriceActionResult<{ cost: number | null }>> {
  const parsed = setCostSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const row = await db.rpc("set_cost", { p_price_id: parsed.data.price_id, p_cost: parsed.data.cost });
    return { ok: true, cost: row && typeof row.cost === "number" ? row.cost : null };
  } catch (error) {
    return failure("set_cost", error);
  }
}

/** «طلب تسعير»: لهذه السيارة (generation) أو عام (general) فيُحفظ للمرات القادمة، أو لهذا الطلب فقط (request) */
export async function resolvePriceRequestAction(input: unknown): Promise<PriceActionResult<{ scope: PriceScope }>> {
  const parsed = resolvePriceRequestSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    await db.rpc("price_request_resolve", {
      p_price_request: data.price_request_id,
      p_price: data.price,
      p_scope: data.scope,
      p_warranty_months: data.warranty_months ?? null,
    });
    // سعر «لهذا الطلب فقط» لا يدخل جدول الأسعار، فلا يتغير الموقع
    if (data.scope !== "request") await refreshSite([TAGS.prices]);
    return { ok: true, scope: data.scope };
  } catch (error) {
    return failure("price_request_resolve", error);
  }
}

/** شرائح السطحة كلها مرة واحدة (الإعداد tow_bands). الشريحة المحذوفة يُمسح سعرها في السجل */
export async function setTowBandsAction(input: unknown): Promise<PriceActionResult<{ bands: TowBand[] }>> {
  const parsed = setTowBandsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const bands = await db.rpc("set_tow_bands", { p_bands: parsed.data.bands });
    await refreshSite([TAGS.settings, TAGS.prices]);
    return { ok: true, bands: Array.isArray(bands) ? bands : [] };
  } catch (error) {
    return failure("set_tow_bands", error);
  }
}

/** مدة الضمان لفئة × جودة (warranty_rules): الكتابة على الجدول نفسه، وRLS تقصرها على القائد */
export async function setWarrantyAction(input: unknown): Promise<PriceActionResult<{ months: number | null }>> {
  const parsed = setWarrantySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const rows = await db.upsert("warranty_rules", [{ category_key: data.category_key, grade_key: data.grade_key, months: data.months }], "category_key,grade_key");
    await refreshSite([...contentTagsFor(["warranty_rules"]), TAGS.prices]);
    return { ok: true, months: rows[0]?.months ?? data.months };
  } catch (error) {
    return failure("warranty_rules", error);
  }
}

/** نسخة طلبات التسعير المفتوحة للتحديث الحي (useLiveChanges)، وفارغة لغير القائد */
export async function priceRequestsVersion(): Promise<string> {
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    return await priceRequestsVersionOf(db);
  } catch (error) {
    unstable_rethrow(error);
    return "";
  }
}
