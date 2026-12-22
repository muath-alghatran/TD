/**
 * سيارات حساب العميل في «كراجي» (برومت v3.0 §4.1): كراجي الضيف ينضم لحسابه عند الدخول، فالسيارة المحفوظة
 * من جهاز آخر تظهر هنا. صف customer_vehicles لا يحمل الماركة والهيكل، فبيانات العرض من كتالوج السيارات
 * بـvehicle_slug وgeneration_id (كما تُحفظ سيارة المنتقي في garageRecordOf). دوال صافية آمنة للمتصفح.
 */
import type { AccountVehicle } from "@/lib/actions/garage";
import { isCompleteVin } from "@/lib/vin";
import type { GaragedVehicle } from "./garage";
import { generationTail, type VehicleCatalog } from "./vehicle-choice";

/** صف الحساب بشكل سيارة كراجي. بلا موديل في الكتالوج: الاسم المحفوظ عنواناً بلا ماركة */
export function accountVehicleToGaraged(v: AccountVehicle, catalog: VehicleCatalog): GaragedVehicle {
  const row = v.vehicle_slug ? catalog.vehicles.find((r) => r.slug === v.vehicle_slug) : undefined;
  const generation = v.generation_id ? catalog.generations.find((g) => g.id === v.generation_id && (!row || g.vehicle_slug === row.slug)) : undefined;
  const base = { id: v.id, trim: "", vin: v.vin ?? "", plate: v.plate ?? "—", savedAt: v.created_at };
  if (!row) return { ...base, make: v.label, model: "", year: v.year ?? 0 };
  return {
    ...base,
    make: row.brand_ar,
    model: row.model_ar,
    year: v.year ?? 0,
    slug: row.slug,
    body: generation?.body ?? row.body,
    ...(generation ? { generationId: generation.id, generationLabel: generationTail(generation), generationCode: generation.code ?? "" } : {}),
  };
}

/**
 * ما يعرضه كراجي: سيارات الحساب (الأقدم أولاً) ثم سيارات الجهاز التي ليست فيه. نفس المعرّف أو نفس رقم
 * الهيكل الكامل سيارة واحدة، وتغلب نسخة الحساب فتبقى معروضة كما رُفعت.
 */
export function mergeAccountGarage(local: readonly GaragedVehicle[], account: readonly AccountVehicle[], catalog: VehicleCatalog): GaragedVehicle[] {
  if (account.length === 0) return [...local];
  const fromAccount = account.map((v) => accountVehicleToGaraged(v, catalog));
  const ids = new Set(fromAccount.map((v) => v.id));
  const vins = new Set(fromAccount.filter((v) => isCompleteVin(v.vin)).map((v) => v.vin.toUpperCase()));
  const onlyLocal = local.filter((v) => !ids.has(v.id) && !(isCompleteVin(v.vin) && vins.has(v.vin.toUpperCase())));
  return [...fromAccount, ...onlyLocal];
}
