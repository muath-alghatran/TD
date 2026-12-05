"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { brandsOf, generationsOf, modelsOf } from "@/lib/data/vehicles";
import { modelYears, pickerStep, type PickerStep, type VehicleCatalog, type VehicleDraft } from "@/lib/vehicle-choice";

export type PickerValue = Pick<VehicleDraft, "brand" | "slug" | "generationId" | "year">;

const STEP_TITLE: Record<Exclude<PickerStep, "done">, string> = {
  brand: "اختر الماركة",
  model: "اختر الموديل",
  generation: "اختر الجيل",
  year: "اختر سنة الصنع",
};

/** أول ما يظهر من السنوات، والأقدم خلف «سنوات أقدم» */
const RECENT_YEARS = 20;

/**
 * تسمية الجيل وحدها على زر. مدى السنوات «2017-2024» يُرسم بعد اسم السيارة والأقدم يمين (ترتيب
 * النص العربي)، ووحده على الزر ينقلب. علامة الحرف العربي (U+061C) قبله تعطي الأرقام سلوكها داخل
 * النص العربي، فيطابق الزر الشريحة والعناوين. العلامة خارج اسم الزر عند قارئ الشاشة، والغلاف
 * يبقيها مع الأرقام في سطر واحد لأن الزر حاوية flex.
 */
export function GenerationLabel({ label }: { label: string }) {
  return (
    <span>
      <span aria-hidden="true">{"\u061C"}</span>
      {label}
    </span>
  );
}

/**
 * منتقي السيارة الموحد (برومت v2.0، القسم 5): ماركة، ثم موديل، ثم جيل، كأزرار كبيرة لا قوائم
 * منسدلة. الموديل بلا أجيال مسجلة يطلب السنة، والموديل بجيل واحد ينتهي عند الموديل. نفسه في
 * القطع والمفاتيح والحجز والسطحة وكراجي، بقائمة ماركات واحدة من جدول vehicles.
 *
 * خطوة واحدة ظاهرة في كل مرة، وفوقها ما اختير (الماركة ثم الموديل) كأزرار ترجع لخطوتها. بعد كل
 * اختيار ينتقل التركيز لعنوان الخطوة التالية، فلا يضيع على لوحة المفاتيح وقارئ الشاشة.
 */
export function VehiclePicker({
  catalog,
  value,
  onChange,
  onNotListed,
}: {
  catalog: VehicleCatalog;
  value: PickerValue;
  onChange: (value: PickerValue) => void;
  /** «سيارتك مو في القائمة؟» — يظهر الزر حين تُمرَّر */
  onNotListed?: () => void;
}) {
  const id = useId();
  const titleRef = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);
  const [olderYears, setOlderYears] = useState(false);

  const done = pickerStep(value, catalog);
  const row = catalog.vehicles.find((v) => v.slug === value.slug && v.brand_ar === value.brand) ?? null;
  const generations = row ? generationsOf(catalog.generations, row.slug) : [];
  // بعد اكتمال الاختيار تبقى آخر خطوة ظاهرة والمختار فيها مضغوط
  const step: Exclude<PickerStep, "done"> = done !== "done" ? done : generations.length > 1 ? "generation" : generations.length === 1 ? "model" : "year";

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  function set(next: PickerValue) {
    moved.current = true;
    onChange(next);
  }

  const brands = brandsOf(catalog.vehicles);
  const models = modelsOf(catalog.vehicles, value.brand);
  const years = modelYears();
  const shownYears = olderYears || (value.year !== "" && years.indexOf(Number(value.year)) >= RECENT_YEARS) ? years : years.slice(0, RECENT_YEARS);

  return (
    <div className="vpick">
      {value.brand && (
        <div className="vpick-trail">
          <button
            type="button"
            className="vpick-crumb"
            aria-label={`غيّر الماركة: ${value.brand}`}
            onClick={() => set({ brand: "", slug: "", generationId: "", year: "" })}
          >
            {value.brand}
            <Icon name="x" size={14} />
          </button>
          {row && step !== "model" && (
            <button
              type="button"
              className="vpick-crumb"
              aria-label={`غيّر الموديل: ${row.model_ar}`}
              onClick={() => set({ brand: value.brand, slug: "", generationId: "", year: "" })}
            >
              {row.model_ar}
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
      )}

      <p id={`${id}-step`} ref={titleRef} tabIndex={-1} className="vpick-title">
        {STEP_TITLE[step]}
      </p>

      {step === "brand" && (
        <div className="vbtn-grid" role="group" aria-labelledby={`${id}-step`}>
          {brands.map((b) => (
            <button key={b} type="button" className="vbtn" aria-pressed={value.brand === b} onClick={() => set({ brand: b, slug: "", generationId: "", year: "" })}>
              {b}
            </button>
          ))}
        </div>
      )}

      {step === "model" && (
        <div className="vbtn-grid" role="group" aria-labelledby={`${id}-step`}>
          {models.map((m) => (
            <button
              key={m.slug}
              type="button"
              className="vbtn"
              aria-pressed={value.slug === m.slug}
              onClick={() => set({ brand: value.brand, slug: m.slug, generationId: "", year: "" })}
            >
              {m.model_ar}
            </button>
          ))}
        </div>
      )}

      {step === "generation" && (
        <div className="vbtn-grid" role="group" aria-labelledby={`${id}-step`}>
          {generations.map((g) => (
            <button
              key={g.id}
              type="button"
              className="vbtn vbtn-num"
              aria-pressed={value.generationId === g.id}
              onClick={() => set({ brand: value.brand, slug: value.slug, generationId: g.id, year: "" })}
            >
              <GenerationLabel label={g.label} />
            </button>
          ))}
        </div>
      )}

      {step === "year" && (
        <>
          <div className="vbtn-grid vbtn-grid-years" role="group" aria-labelledby={`${id}-step`}>
            {shownYears.map((y) => (
              <button
                key={y}
                type="button"
                className="vbtn vbtn-num"
                aria-pressed={value.year === String(y)}
                onClick={() => set({ brand: value.brand, slug: value.slug, generationId: "", year: String(y) })}
              >
                {y}
              </button>
            ))}
          </div>
          {shownYears.length < years.length && (
            <button type="button" className="vpick-more" onClick={() => setOlderYears(true)}>
              سنوات أقدم
              <Icon name="chevronDown" size={16} />
            </button>
          )}
        </>
      )}

      {onNotListed && (
        <button type="button" className="vpick-more" onClick={onNotListed}>
          سيارتك مو في القائمة؟
        </button>
      )}
    </div>
  );
}
