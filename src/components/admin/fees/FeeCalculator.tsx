"use client";

import { useMemo, useState } from "react";
import type { CityOption, FeeSettings, PartShipView, ZoneView } from "@/lib/db/admin/fees";
import {
  DEFAULT_SHIPPING_SETTINGS,
  shippingQuote,
  volumetricKg,
  type ShippingLine,
  type ShippingPartType,
  type ShippingRate,
} from "@/lib/domain/shipping";
import { formatRiyal } from "@/lib/xlsx/money";
import { Chip } from "../kit/Chip";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { boxText, kgText, LANE_LABEL, SHIP_POLICY_LABEL } from "./format";

interface Pick {
  id: number;
  part_key: string;
  quantity: string;
}

const REASON_TEXT: Readonly<Record<string, string>> = {
  not_shippable: "قطعة ما تُشحن",
  unknown_part: "قطعة غير معروفة",
  centre_only: "المركز فقط",
  carrier_approval: "تحتاج موافقة الناقل",
  missing_box: "بلا كرتون افتراضي",
  city_unknown: "اختر المدينة",
  empty: "اختر قطعة واحدة على الأقل",
  no_zone: "المدينة بلا منطقة رسوم",
  no_rate: "ما فيه شريحة تغطي هذا الوزن",
  freight_quote: "نقل المدن بلا شريحة تغطي هذا الوزن",
};

/**
 * حاسبة تحقق للقائد (برومت v3.0 §5.4، الملحق ب 16.2): يختار مدينة وقطعاً فيرى الكرتون والوزن المحتسب
 * والشريحة والرسم، أو «بعد التأكيد»، أو المنع بسببه. الحساب بدالة shippingQuote نفسها التي يحسب بها
 * الموقع والطلبات (src/lib/domain/shipping.ts) على المحفوظ في القاعدة الآن، فتتغير النتيجة مباشرة بعد
 * حفظ شريحة أو كرتون. تتجاوز إعداد إيقاف التوصيل وتفعيل المدينة لأن غرضها فحص الأرقام، وتنبّه إليهما.
 */
export function FeeCalculator({ zones, cities, parts, settings }: { zones: ZoneView[]; cities: CityOption[]; parts: PartShipView[]; settings: FeeSettings }) {
  const [cityId, setCityId] = useState("");
  const [picks, setPicks] = useState<Pick[]>([{ id: 1, part_key: "", quantity: "1" }]);
  const [nextId, setNextId] = useState(2);

  const partTypes = useMemo<ShippingPartType[]>(
    () =>
      parts.map((p) => ({
        key: p.key,
        name: p.name,
        default_box: p.default_box,
        ship_policy: p.ship_policy,
        separate_carton: p.separate_carton,
        carrier_approval_required: p.carrier_approval_required,
      })),
    [parts],
  );
  const tiers = useMemo<ShippingRate[]>(
    () => zones.flatMap((z) => [...z.parcel, ...z.freight].map((r) => ({ fee_zone_id: z.id, lane: r.lane, max_weight_kg: r.max_weight_kg, fee: r.fee, effective_from: r.effective_from }))),
    [zones],
  );
  const city = cities.find((c) => c.id === cityId) ?? null;
  const lines: ShippingLine[] = picks
    .filter((p) => p.part_key)
    .map((p) => ({ item_ref: p.part_key, quantity: Math.max(1, Math.floor(Number(p.quantity) || 1)) }));

  const quote = useMemo(
    () =>
      shippingQuote({
        items: lines,
        partTypes,
        city: city ? { id: city.id, name_ar: city.name_ar, active: true, fee_zone_id: city.fee_zone_id } : null,
        zones: zones.map((z) => ({ id: z.id, name: z.name })),
        tiers,
        settings: {
          ...DEFAULT_SHIPPING_SETTINGS,
          city_delivery_enabled: true,
          volumetric_divisor: settings.volumetric_divisor,
          weight_rounding_kg: settings.weight_rounding_kg,
          max_parcel_kg: settings.max_parcel_kg,
          free_shipping_threshold: null,
        },
      }),
    // lines مشتقة من picks
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picks, cityId, partTypes, tiers, zones, city, settings],
  );

  const notes: string[] = [];
  if (city && !city.active) notes.push(`مدينة ${city.name_ar} غير مفعلة للتوصيل حالياً: العميل ما يشوف هذا الرسم قبل التفعيل.`);
  if (!settings.city_delivery_enabled) notes.push("التوصيل للمدن مطفأ في الإعدادات: الحاسبة تتجاوز الإيقاف لفحص الأرقام فقط.");

  const verdictTone = quote.status === "ok" ? "ok" : quote.status === "needs_quote" ? "wait" : "outline";
  const basis = quote.basis;
  const reason = quote.reason ? (REASON_TEXT[quote.reason] ?? quote.reason) : null;
  const ready = !!city && lines.length > 0;

  return (
    <div className="card adm-fe-calc">
      <div className="adm-fe-form">
        <Field label="المدينة">
          {(p) => (
            <select {...p} className="select" value={cityId} onChange={(e) => setCityId(e.target.value)}>
              <option value="">اختر مدينة</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_ar}
                  {c.active ? "" : " (غير مفعلة)"}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className="adm-fe-picks" role="group" aria-label="القطع">
        {picks.map((pick, i) => (
          <div key={pick.id} className="adm-fe-pick">
            <Field label={`القطعة ${i + 1}`}>
              {(p) => (
                <select
                  {...p}
                  className="select"
                  value={pick.part_key}
                  onChange={(e) => setPicks((list) => list.map((x) => (x.id === pick.id ? { ...x, part_key: e.target.value } : x)))}
                >
                  <option value="">اختر قطعة</option>
                  {parts.map((part) => (
                    <option key={part.key} value={part.key}>
                      {part.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="الكمية">
              {(p) => (
                <input
                  {...p}
                  className="input"
                  inputMode="numeric"
                  dir="ltr"
                  autoComplete="off"
                  value={pick.quantity}
                  onChange={(e) => setPicks((list) => list.map((x) => (x.id === pick.id ? { ...x, quantity: e.target.value } : x)))}
                />
              )}
            </Field>
            {picks.length > 1 ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicks((list) => list.filter((x) => x.id !== pick.id))} aria-label={`شيل القطعة ${i + 1}`}>
                شيل
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
        <div className="adm-fe-form-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setPicks((list) => [...list, { id: nextId, part_key: "", quantity: "1" }]);
              setNextId((n) => n + 1);
            }}
          >
            أضف قطعة
          </button>
        </div>
      </div>

      <div className="adm-fe-calc-result" aria-live="polite" data-testid="fee-calc-result">
        {!ready ? (
          <EmptyState icon="scanSearch" title="اختر مدينة وقطعة" heading={3} compact>
            تطلع هنا الكراتين والوزن المحتسب والشريحة والرسم، أو سبب المنع.
          </EmptyState>
        ) : (
          <>
            <p className="adm-fe-calc-verdict">
              {quote.status === "ok" ? (
                <>
                  الرسم: <span className="num">{formatRiyal(quote.fee ?? 0)} ر.س</span>
                </>
              ) : quote.status === "needs_quote" ? (
                "الرسم: بعد التأكيد"
              ) : (
                "ممنوع: ما يُشحن"
              )}{" "}
              <Chip tone={verdictTone}>{quote.status === "ok" ? "جاهز" : quote.status === "needs_quote" ? "طلب تسعير شحن" : "ممنوع"}</Chip>
            </p>
            {reason ? <p className="adm-xl-note">السبب: {reason}</p> : null}
            {quote.blocked_items.length > 0 ? (
              <ul className="adm-fe-calc-list" aria-label="قطع ممنوعة">
                {quote.blocked_items.map((b) => (
                  <li key={`${b.item_ref}-${b.reason}`}>
                    <span>{parts.find((p) => p.key === b.item_ref)?.name ?? b.item_ref}</span>
                    <span>{REASON_TEXT[b.reason] ?? b.reason}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {basis ? (
              <>
                <ul className="adm-fe-calc-list" aria-label="أساس الحساب">
                  <li>
                    <span>المنطقة</span>
                    <span className="num">{basis.zone_name ?? "بلا منطقة"}</span>
                  </li>
                  <li>
                    <span>المسار</span>
                    <span className="num">{LANE_LABEL[basis.lane]}</span>
                  </li>
                  <li>
                    <span>معامل الوزن الحجمي · خطوة التقريب</span>
                    <span className="num">
                      {basis.divisor} · {kgText(basis.step_kg)}
                    </span>
                  </li>
                  <li>
                    <span>الوزن المحتسب الكلي</span>
                    <span className="num" data-testid="fee-calc-chargeable">
                      {kgText(basis.chargeable_kg)}
                    </span>
                  </li>
                  {basis.lane === "freight" ? (
                    <li>
                      <span>شريحة نقل المدن</span>
                      <span className="num">{basis.rate_max_kg === null ? "—" : `حتى ${kgText(basis.rate_max_kg)}`}</span>
                    </li>
                  ) : null}
                </ul>
                <table className="adm-fe-table">
                  <caption className="visually-hidden">الطرود: الحجمي والفعلي والمحتسب والشريحة</caption>
                  <thead>
                    <tr>
                      <th scope="col">الكرتون</th>
                      <th scope="col">حجمي</th>
                      <th scope="col">فعلي</th>
                      <th scope="col">محتسب</th>
                      <th scope="col">الشريحة</th>
                      <th scope="col">الرسم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {basis.parcels.map((p, i) => (
                      <tr key={i}>
                        <th scope="row">
                          {p.items.map((it) => `${parts.find((x) => x.key === it.item_ref)?.name ?? it.item_ref}${it.quantity > 1 ? ` × ${it.quantity}` : ""}`).join("، ")}
                          {p.oversize ? " (فوق حد الطرد)" : ""}
                        </th>
                        <td className="num">{kgText(volumetricKg(p.volume_cm3, basis.divisor))}</td>
                        <td className="num">{kgText(p.actual_kg)}</td>
                        <td className="num">{kgText(p.chargeable_kg)}</td>
                        <td className="num">{p.rate_max_kg === null ? "—" : `حتى ${kgText(p.rate_max_kg)}`}</td>
                        <td className="num">{p.fee === null ? "—" : `${formatRiyal(p.fee)} ر.س`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}
            {lines.length > 0 ? (
              <p className="adm-xl-note">
                {lines
                  .map((l) => {
                    const p = parts.find((x) => x.key === l.item_ref);
                    return p ? `${p.name}: ${boxText(p.default_box)} · ${SHIP_POLICY_LABEL[p.ship_policy]}` : l.item_ref;
                  })
                  .join(" — ")}
              </p>
            ) : null}
          </>
        )}
        {notes.map((n) => (
          <p key={n} className="adm-xl-note">
            {n}
          </p>
        ))}
      </div>
    </div>
  );
}
