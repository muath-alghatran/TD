"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { setTowBandsAction } from "@/lib/actions/admin/prices";
import type { TowBandRow, TowPricing } from "@/lib/db/admin/prices";
import type { TowBand } from "@/lib/db/types";
import { parseKmInput, PRICE_MESSAGES, towBandKey, towBandLabel, towBandsIssue } from "@/lib/validation/admin/prices";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { DetailSection } from "../kit/DetailLayout";
import { EmptyState } from "../kit/EmptyState";
import { Field, FormRow } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { kmRangeText, priceText } from "./format";
import { PriceCellEditor } from "./PriceCellEditor";

function plain(band: TowBandRow): TowBand {
  return { key: band.key, label: band.label, scope: band.scope, km_from: band.km_from, km_to: band.km_to };
}

/**
 * شرائح السطحة (برومت v3.0 §5.4): تعرّف هنا بالنطاق (داخل المدينة أو خارجها) ومدى الكيلومترات، ولكل
 * شريحة سعرها. تبدأ فارغة: لا شرائح ولا أسعار مخترعة. حذف شريحة يمسح سعرها (بتأكيد وتراجع). نص السياسة
 * ونطاق الخدمة يحررهما قسم المحتوى، لا هذه الشاشة.
 */
export function TowBands({ pricing }: { pricing: TowPricing }) {
  const router = useRouter();
  const toast = useToast();
  const [scope, setScope] = useState<"inside" | "outside">("inside");
  const [from, setFrom] = useState("0");
  const [to, setTo] = useState("");
  const [label, setLabel] = useState("");
  const [errors, setErrors] = useState<{ from?: string; to?: string; label?: string; form?: string }>({});
  const [adding, setAdding] = useState<TowBand | null>(null);
  const [removing, setRemoving] = useState<TowBandRow | null>(null);

  const existing = pricing.bands.map(plain);

  async function write(next: TowBand[]): Promise<string | null> {
    const result = await setTowBandsAction({ bands: next });
    return result.ok ? null : result.error;
  }

  function review(event: FormEvent) {
    event.preventDefault();
    const f = parseKmInput(from);
    const t = to.trim() === "" ? ({ ok: true, km: null } as const) : parseKmInput(to);
    const next: typeof errors = {};
    if (!f.ok || f.km === null) next.from = PRICE_MESSAGES.band_from;
    if (!t.ok) next.to = PRICE_MESSAGES.band_to;
    if (f.ok && f.km !== null && t.ok && t.km !== null && t.km <= f.km) next.to = PRICE_MESSAGES.band_to;
    const kmFrom = f.ok && f.km !== null ? f.km : 0;
    const kmTo = t.ok ? t.km : null;
    const name = (label.trim() || towBandLabel(scope, kmFrom, kmTo, pricing.city)).slice(0, 60);
    if (Object.keys(next).length > 0) return setErrors(next);
    const band: TowBand = { key: towBandKey(scope, kmFrom, kmTo, new Set(existing.map((b) => b.key))), label: name, scope, km_from: kmFrom, km_to: kmTo };
    const issue = towBandsIssue([...existing, band]);
    if (issue) return setErrors({ form: issue.message });
    setErrors({});
    setAdding(band);
  }

  async function add(): Promise<string | null> {
    if (!adding) return null;
    const error = await write([...existing, adding]);
    if (error) return error;
    toast.show({ message: `انضافت شريحة «${adding.label}»، حط سعرها`, tone: "success" });
    setAdding(null);
    setLabel("");
    setTo("");
    router.refresh();
    return null;
  }

  async function remove(): Promise<string | null> {
    if (!removing) return null;
    const gone = removing;
    const error = await write(existing.filter((b) => b.key !== gone.key));
    if (error) return error;
    toast.show({
      message: `انحذفت شريحة «${gone.label}»`,
      undo: {
        onUndo: async () => {
          const back = await write([...existing]);
          toast.show(back ? { message: back, tone: "error" } : { message: `رجعت شريحة «${gone.label}»، وسعرها يحتاج تعيين من جديد` });
          router.refresh();
        },
      },
    });
    setRemoving(null);
    router.refresh();
    return null;
  }

  return (
    <>
      <DetailSection title="الشرائح وأسعارها">
        {pricing.bands.length === 0 ? (
          <EmptyState icon="truck" title="ما عرّفت شرائح السطحة بعد">
            عرّف الشريحة الأولى بنطاقها (داخل {pricing.city} أو خارجها) ومداها بالكيلومتر، وبعدها حط سعرها. بدون شرائح ما يظهر للعميل سعر للسطحة.
          </EmptyState>
        ) : (
          <ul className="adm-ov-list" aria-label="شرائح السطحة">
            {pricing.bands.map((band) => (
              <li key={band.key} className="adm-ov-row">
                <div className="adm-ov-name">
                  <strong>{band.label}</strong>
                  <span className="adm-pc-sub">
                    {band.scope === "inside" ? `داخل ${pricing.city}` : `خارج ${pricing.city}`} · {kmRangeText(band.km_from, band.km_to)}
                  </span>
                </div>
                <PriceCellEditor
                  compact
                  target={{ item_type: "tow", item_ref: band.key, grade: null, generation_id: null }}
                  label={`سطحة ${band.label}`}
                  current={band.cell}
                  fields={{ warranty: false, availability: false }}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRemoving(band)} aria-label={`احذف شريحة ${band.label}`}>
                  احذف
                </button>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection title="أضف شريحة">
        <form className="adm-ov-add" onSubmit={review} noValidate aria-label="إضافة شريحة سطحة">
          <FormRow cols={3}>
            <Field label="النطاق">
              {(p) => (
                <select {...p} className="input" value={scope} onChange={(e) => setScope(e.target.value as "inside" | "outside")}>
                  <option value="inside">داخل {pricing.city}</option>
                  <option value="outside">خارج {pricing.city}</option>
                </select>
              )}
            </Field>
            <Field label="من كم" error={errors.from}>
              {(p) => <input {...p} className="input" inputMode="numeric" dir="ltr" autoComplete="off" value={from} onChange={(e) => setFrom(e.target.value)} />}
            </Field>
            <Field label="إلى كم" error={errors.to} hint="فارغ = فأكثر (آخر شريحة)">
              {(p) => <input {...p} className="input" inputMode="numeric" dir="ltr" autoComplete="off" value={to} onChange={(e) => setTo(e.target.value)} />}
            </Field>
          </FormRow>
          <Field label="اسم الشريحة" optional error={errors.label} hint="يتولد من النطاق والمدى إن تركته فارغاً">
            {(p) => <input {...p} className="input" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />}
          </Field>
          {errors.form ? (
            <p className="form-error" role="alert">
              {errors.form}
            </p>
          ) : null}
          <div className="adm-pc-actions">
            <button type="submit" className="btn btn-primary btn-sm">
              راجع الشريحة
            </button>
          </div>
        </form>
      </DetailSection>

      {adding ? (
        <ConfirmDialog
          open
          onClose={() => setAdding(null)}
          title="إضافة شريحة سطحة"
          details={[`«${adding.label}»`, `${adding.scope === "inside" ? "داخل" : "خارج"} ${pricing.city} · ${kmRangeText(adding.km_from, adding.km_to)}`, "تبدأ بلا سعر، وتحط سعرها بعدها"]}
          confirmLabel="أضف الشريحة"
          onConfirm={add}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          open
          onClose={() => setRemoving(null)}
          title={`حذف شريحة ${removing.label}`}
          details={[`ينمسح سعرها (${priceText(removing.cell.price)}) من الأسعار`, "طلبات السطحة المعتمدة تبقى بسعرها المثبّت", "تقدر تتراجع من الإشعار، لكن السعر يحتاج تعيين من جديد"]}
          confirmLabel="احذف الشريحة"
          tone="danger"
          acknowledge="فهمت أن سعر الشريحة ينمسح"
          onConfirm={remove}
        />
      ) : null}
    </>
  );
}
