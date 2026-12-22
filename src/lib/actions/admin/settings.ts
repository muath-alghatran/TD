"use server";
/**
 * حفظ الإعدادات (برومت v3.0 §5.11) — للقائد وحده. الترتيب (خطة v3.0 §8): تحقق zod لمجموعة الإعدادات،
 * ثم الجلسة (requireLeader: القائد بتطبيق التحقق)، ثم كتابة المجموعة في جملة واحدة. القاعدة تتحقق مرة
 * ثانية: RLS على settings للقائد وحده، ومحفز التدقيق يسجّل القيمة قبل وبعد باسم الفاعل. بعد كل حفظ
 * revalidateContent بوسم الإعدادات (والمحتوى حين تتغير أنواع القطع)، فيتحدث الدوام وغيره في الموقع بلا نشر.
 */
import { unstable_rethrow } from "next/navigation";
import { TAGS, type DataTag } from "@/lib/data/tags";
import { loadSettingValues, setVinExempt, writeSettings, GROUP_KEYS, type SettingWrite } from "@/lib/db/admin/settings";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { revalidateContent } from "@/lib/db/revalidate";
import { requireLeader } from "@/lib/db/session";
import type { Json, SettingKey } from "@/lib/db/types";
import { firstSettingsIssue, saveSettingsSchema, SETTINGS_SCHEMAS, type SettingsGroup } from "@/lib/validation/admin/settings";

export interface SettingsFailure {
  ok: false;
  error: string;
  code: string;
  /** مسار الحقل في المجموعة («hours.periods.0.to») */
  path?: string | null;
}

export type SaveSettingsResult = { ok: true; group: SettingsGroup; changed: SettingKey[]; vinChanged: number } | SettingsFailure;

function failure(scope: string, error: unknown): SettingsFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (e.code !== "42501" && e.code !== "22023" && e.code !== "PT401" && e.code !== "PT404") {
    console.error(`[admin:settings] ${scope}`, e.code, String(e.dbMessage));
  }
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

/** مفاتيح المجموعة ← قيمها الجديدة، من القيم الصحيحة */
function writesFor(group: SettingsGroup, data: Record<string, unknown>, current: Record<string, unknown>): SettingWrite[] {
  const w = (key: SettingKey, value: unknown): SettingWrite => ({ key, value: value as Json });
  switch (group) {
    case "center":
      // الحقول غير المعروضة (إن وُجدت) تبقى كما هي
      return [w("center", { ...((current.center as Record<string, unknown> | undefined) ?? {}), ...data })];
    case "hours":
      return [w("hours", data.hours), w("holidays", data.holidays)];
    case "seasons":
      return [w("seasons", data.seasons)];
    case "booking": {
      const cap = data.slot_capacity as { alignment: number | null; electrical: number | null };
      const slot: Record<string, number> = {};
      if (cap.alignment !== null) slot.alignment = cap.alignment;
      if (cap.electrical !== null) slot.electrical = cap.electrical;
      return [w("slot_capacity", slot), w("outside_hours_offset_hours", data.outside_hours_offset_hours), w("reply_window_hours", data.reply_window_hours), w("payment_window_hours", data.payment_window_hours)];
    }
    case "pricing":
      return [w("show_prices", data.show_prices), w("deposit_percent", data.deposit_percent)];
    case "delivery":
      return [
        w("city_delivery_enabled", data.city_delivery_enabled),
        w("local_delivery_enabled", data.local_delivery_enabled),
        w("vin_required_for_delivery", data.vin_required_for_delivery),
        w("free_shipping_threshold", data.free_shipping_threshold),
      ];
    case "vat":
      return [w("vat", { mode: data.mode, vat_number: data.vat_number, deregistration_effective_date: data.deregistration_effective_date })];
    case "returns":
      return [w("return_days", data.return_days), w("damage_report_hours", data.damage_report_hours), w("stale_shipment_days", data.stale_shipment_days), w("late_credit", data.late_credit)];
    case "weight":
      return [w("volumetric_divisor", data.volumetric_divisor), w("weight_rounding_kg", data.weight_rounding_kg), w("max_parcel_kg", data.max_parcel_kg), w("cutoff_prep_hours", data.cutoff_prep_hours)];
    case "agent":
      return [w("agent_hours", data.agent_hours), w("agent_reply_hours", data.agent_reply_hours)];
    case "alerts":
      return [w("margin_alert_percent", data.margin_alert_percent), w("quiet_hours", data.quiet_hours), w("istimara_retention_days", data.istimara_retention_days)];
  }
}

/** يحفظ مجموعة إعدادات كاملة. المدخل: `{ group, values }` */
export async function saveSettingsAction(input: unknown): Promise<SaveSettingsResult> {
  const envelope = saveSettingsSchema.safeParse(input);
  if (!envelope.success) return { ok: false, error: firstSettingsIssue(envelope.error).message, code: "invalid_entry" };
  const group = envelope.data.group;
  const parsed = SETTINGS_SCHEMAS[group].safeParse(envelope.data.values);
  if (!parsed.success) {
    const issue = firstSettingsIssue(parsed.error);
    return { ok: false, error: issue.message, code: "invalid_entry", path: issue.path };
  }
  const data = parsed.data as Record<string, unknown>;
  try {
    const { db, staff } = await requireLeader({ onFail: "throw" });
    const keys = GROUP_KEYS[group];
    const { values } = await loadSettingValues(db, keys);
    const writes = writesFor(group, data, values as unknown as Record<string, unknown>);
    await writeSettings(db, writes, staff.id);
    let vinChanged = 0;
    const tags = new Set<DataTag>([TAGS.settings, TAGS.content]);
    if (group === "delivery") {
      const { added, removed } = await setVinExempt(db, data.vin_exempt_types as string[]);
      vinChanged = added.length + removed.length;
    }
    try {
      await revalidateContent([...tags]);
    } catch (error) {
      unstable_rethrow(error);
      // الكتابة تمت: الموقع يتجدد خلال 60 ثانية حتى لو تعذّر التحديث الفوري
      console.error("[admin:settings] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
    }
    return { ok: true, group, changed: writes.map((x) => x.key), vinChanged };
  } catch (error) {
    return failure(`save:${group}`, error);
  }
}
