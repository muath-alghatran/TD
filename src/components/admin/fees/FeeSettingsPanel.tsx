import Link from "next/link";
import type { FeeSettings } from "@/lib/db/admin/fees";
import { formatRiyal } from "@/lib/xlsx/money";
import { adminHref } from "../shell/surface";
import { kgText } from "./format";

/**
 * الإعدادات التي تقرؤها رسوم الشحن، للقراءة هنا: تعديلها من /admin/settings (للقائد). حد الشحن المجاني
 * مطفأ حتى يقرر المالك، ورقم الهيكل شرط التوصيل.
 */
export function FeeSettingsPanel({ settings }: { settings: FeeSettings }) {
  const settingsHref = adminHref("/settings");
  const rows: [string, string][] = [
    ["التوصيل للمدن", settings.city_delivery_enabled ? "مفعّل" : "مطفأ"],
    ["حد الشحن المجاني", settings.free_shipping_threshold === null ? "مطفأ" : `${formatRiyal(settings.free_shipping_threshold)} ر.س`],
    ["معامل الوزن الحجمي", String(settings.volumetric_divisor)],
    ["خطوة تقريب الوزن", kgText(settings.weight_rounding_kg)],
    ["حد الطرد", kgText(settings.max_parcel_kg)],
    ["رقم الهيكل للتوصيل", settings.vin_required_for_delivery ? "مطلوب" : "غير مطلوب"],
  ];
  return (
    <div className="card adm-fe-card">
      <dl className="adm-fe-readonly">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <Link href={settingsHref} className="adm-fe-link">
        عدّل هذي القيم من الإعدادات
      </Link>
    </div>
  );
}
