"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { setModelPriceAction, setPriceAction } from "@/lib/actions/admin/prices";
import type { GradeOption, OverrideRow, VehicleOption } from "@/lib/db/admin/prices";
import { normalizeArabic } from "@/lib/arabic-text";
import { parseSarInput, PRICE_MESSAGES, type PriceValuesInput } from "@/lib/validation/admin/prices";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { EmptyState } from "../kit/EmptyState";
import { Field, FormRow } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { priceText } from "./format";
import { PriceCellEditor } from "./PriceCellEditor";

const ALL_GENERATIONS = "__all__";

/** اسم الجيل في القوائم: «J200، حتى 2021 (2008-2021)» */
function generationLabel(g: VehicleOption["generations"][number]): string {
  const years = g.year_from || g.year_to ? ` (${g.year_from ?? ""}-${g.year_to ?? ""})` : "";
  return `${g.code ? `${g.code}، ` : ""}${g.label}${years}`;
}

function vehicleName(v: VehicleOption): string {
  const brand = v.brand_ar.trim();
  return v.model_ar.startsWith(brand) ? v.model_ar : `${brand} ${v.model_ar}`;
}

/** بحث بالشركة والموديل والجيل عربياً أو إنجليزياً */
export function matchVehicle(v: VehicleOption, query: string): boolean {
  const q = normalizeArabic(query).toLowerCase();
  if (!q) return true;
  const hay = [v.brand_ar, v.model_ar, v.brand_en, v.model_en, ...v.generations.flatMap((g) => [g.code ?? "", g.label])]
    .map((s) => normalizeArabic(s).toLowerCase())
    .join(" ");
  return q.split(/\s+/).every((word) => hay.includes(word));
}

/**
 * تخصيصات الأجيال لبند (قطعة أو خدمة شغل يد) — برومت v3.0 §5.4: بحث بالشركة والموديل والجيل، وسعر
 * لجيل واحد أو «طبّق على كل أجيال الموديل» (كلها أو لا شيء)، وكل تخصيص قابل للتعديل والمسح بتأكيد
 * وتراجع. العميل بهذا الجيل يرى التخصيص، وغيره يرى السعر العام.
 */
export function GenerationOverrides({
  itemType,
  itemRef,
  label,
  grades,
  overrides,
  vehicles,
}: {
  itemType: "part" | "labor";
  itemRef: string;
  label: string;
  /** للقطع: جودة لكل تخصيص. لشغل اليد: فارغة (بلا جودة) */
  grades: readonly GradeOption[];
  overrides: readonly OverrideRow[];
  vehicles: readonly VehicleOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [vehicleSlug, setVehicleSlug] = useState("");
  const [generation, setGeneration] = useState(ALL_GENERATIONS);
  const [grade, setGrade] = useState(grades[0]?.key ?? "");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | { halalas: number }>(null);
  const [clearing, setClearing] = useState<OverrideRow | null>(null);

  const matches = useMemo(() => vehicles.filter((v) => matchVehicle(v, query)), [vehicles, query]);
  const selected = vehicles.find((v) => v.slug === vehicleSlug) ?? null;
  const gradeName = (key: string | null) => (key ? (grades.find((g) => g.key === key)?.name ?? key) : null);
  const needsGrade = itemType === "part";

  function review(event: FormEvent) {
    event.preventDefault();
    if (!selected) return setError(PRICE_MESSAGES.vehicle);
    const parsed = parseSarInput(price);
    if (!parsed.ok || parsed.halalas === null) return setError(parsed.ok || parsed.reason === "format" ? PRICE_MESSAGES.price : PRICE_MESSAGES.price_max);
    if (needsGrade && !grade) return setError("اختر الجودة");
    setError(null);
    setConfirm({ halalas: parsed.halalas });
  }

  async function save(): Promise<string | null> {
    if (!selected || !confirm) return null;
    const values: PriceValuesInput = { price: confirm.halalas };
    const gradeValue = needsGrade ? grade : null;
    const result =
      generation === ALL_GENERATIONS
        ? await setModelPriceAction({ item_type: itemType, item_ref: itemRef, grade: gradeValue, vehicle_slug: selected.slug, values })
        : await setPriceAction({ item_type: itemType, item_ref: itemRef, grade: gradeValue, generation_id: generation, values });
    if (!result.ok) return result.error;
    toast.show({ message: `انحفظ تخصيص ${vehicleName(selected)}: ${priceText(confirm.halalas)}`, tone: "success" });
    setConfirm(null);
    setPrice("");
    router.refresh();
    return null;
  }

  async function clearOverride(): Promise<string | null> {
    if (!clearing) return null;
    const row = clearing;
    const previous = row.cell;
    const result = await setPriceAction({
      item_type: itemType,
      item_ref: itemRef,
      grade: row.grade,
      generation_id: row.generation_id,
      values: { price: null, warranty_months: null, available: null },
    });
    if (!result.ok) return result.error;
    toast.show({
      message: `انمسح تخصيص ${row.vehicle_name} ${row.generation_name}`,
      undo: {
        onUndo: async () => {
          const back = await setPriceAction({
            item_type: itemType,
            item_ref: itemRef,
            grade: row.grade,
            generation_id: row.generation_id,
            values: { price: previous.price, warranty_months: previous.warranty_months, available: previous.available },
          });
          toast.show(back.ok ? { message: "رجع التخصيص" } : { message: back.error, tone: "error" });
          router.refresh();
        },
      },
    });
    setClearing(null);
    router.refresh();
    return null;
  }

  const fields = { warranty: itemType === "part", availability: itemType === "part" };

  return (
    <div className="adm-ov">
      {overrides.length === 0 ? (
        <EmptyState icon="car" compact title="ما فيه تخصيصات أجيال">
          العميل يشوف السعر العام لكل السيارات. أضف تخصيصاً لجيل لما يختلف سعره عن العام.
        </EmptyState>
      ) : (
        <ul className="adm-ov-list" aria-label={`تخصيصات ${label}`}>
          {overrides.map((row) => (
            <li key={`${row.generation_id}|${row.grade ?? ""}`} className="adm-ov-row">
              <div className="adm-ov-name">
                <strong>{row.vehicle_name}</strong>
                <span className="adm-pc-sub">
                  {row.generation_name}
                  {gradeName(row.grade) ? ` · ${gradeName(row.grade)}` : ""}
                </span>
              </div>
              <PriceCellEditor
                compact
                target={{ item_type: itemType, item_ref: itemRef, grade: row.grade, generation_id: row.generation_id }}
                label={`${label} · ${row.vehicle_name} ${row.generation_name}`}
                current={row.cell}
                fields={fields}
              />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setClearing(row)} aria-label={`امسح تخصيص ${row.vehicle_name} ${row.generation_name}`}>
                امسح
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="adm-ov-add" onSubmit={review} noValidate aria-label="إضافة تخصيص لجيل">
        <h3 className="adm-ov-title">أضف تخصيصاً</h3>
        <Field label="ابحث بالشركة أو الموديل أو الجيل">
          {(p) => <input {...p} type="search" className="input" autoComplete="off" placeholder="مثال: لاندكروزر J200" value={query} onChange={(e) => setQuery(e.target.value)} />}
        </Field>
        <FormRow cols={needsGrade ? 3 : 2}>
          <Field label="الموديل" error={error === PRICE_MESSAGES.vehicle ? error : null}>
            {(p) => (
              <select
                {...p}
                className="input"
                value={vehicleSlug}
                onChange={(e) => {
                  setVehicleSlug(e.target.value);
                  setGeneration(ALL_GENERATIONS);
                }}
              >
                <option value="">اختر الموديل ({matches.length})</option>
                {matches.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {vehicleName(v)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="الجيل">
            {(p) => (
              <select {...p} className="input" value={generation} onChange={(e) => setGeneration(e.target.value)} disabled={!selected}>
                <option value={ALL_GENERATIONS}>طبّق على كل أجيال الموديل</option>
                {selected?.generations.map((g) => (
                  <option key={g.id} value={g.id}>
                    {generationLabel(g)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {needsGrade ? (
            <Field label="الجودة">
              {(p) => (
                <select {...p} className="input" value={grade} onChange={(e) => setGrade(e.target.value)}>
                  {grades.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : null}
        </FormRow>
        <Field label="السعر بالريال" error={error && error !== PRICE_MESSAGES.vehicle ? error : null}>
          {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} />}
        </Field>
        <div className="adm-pc-actions">
          <button type="submit" className="btn btn-primary btn-sm">
            راجع التخصيص
          </button>
        </div>
      </form>

      {confirm && selected ? (
        <ConfirmDialog
          open
          onClose={() => setConfirm(null)}
          title={`تخصيص سعر ${label}`}
          details={[
            `${vehicleName(selected)}${generation === ALL_GENERATIONS ? `: كل الأجيال (${selected.generations.length})` : `: ${generationLabel(selected.generations.find((g) => g.id === generation) ?? selected.generations[0])}`}`,
            `السعر: ${priceText(confirm.halalas)}${needsGrade ? ` · ${gradeName(grade)}` : ""}`,
            "العميل بهذه السيارة يشوف هذا السعر بدل العام",
          ]}
          confirmLabel="احفظ التخصيص"
          onConfirm={save}
        />
      ) : null}
      {clearing ? (
        <ConfirmDialog
          open
          onClose={() => setClearing(null)}
          title={`مسح تخصيص ${clearing.vehicle_name} ${clearing.generation_name}`}
          details={[`يرجع هذا الجيل للسعر العام بدل ${priceText(clearing.cell.price)}`, "تقدر تتراجع من الإشعار بعد المسح"]}
          confirmLabel="امسح التخصيص"
          tone="danger"
          acknowledge="فهمت أن السعر الخاص بهذا الجيل ينمسح"
          onConfirm={clearOverride}
        />
      ) : null}
    </div>
  );
}
