"use client";

import { useId, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { searchableArabic } from "@/lib/arabic-text";
import type { OrderCity } from "@/lib/db/orders/preview";

const MAX_SHOWN = 8;

/**
 * مدينة التوصيل من المدن المفعّلة (cities): بحث عربي يتجاوز الهمزات والتاء المربوطة. اختيار المدينة
 * يُظهر اسمها بزر «غيّر»، والقائمة أزرار حقيقية (تُقرأ وتُلمس 44px) لا قائمة مخصصة.
 */
export function CityField({
  cities,
  value,
  onChange,
  error,
  unavailableNote,
}: {
  cities: readonly OrderCity[];
  value: string | null;
  onChange: (id: string | null) => void;
  error: string | null;
  /** ملاحظة تظهر تحت الحقل (مثل توقف التوصيل المؤقت) */
  unavailableNote?: string | null;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const selected = cities.find((c) => c.id === value) ?? null;
  const index = useMemo(() => cities.map((c) => ({ city: c, text: searchableArabic(`${c.name_ar} ${c.region ?? ""}`) })), [cities]);
  const q = searchableArabic(query);
  const matches = q ? index.filter((e) => e.text.includes(q)).map((e) => e.city) : index.map((e) => e.city);

  if (selected) {
    return (
      <div className="form-block">
        <span className="label">المدينة</span>
        <div className="cell co-city-picked">
          <Icon name="mapPin" size={18} />
          <span className="co-city-name">
            {selected.name_ar}
            {selected.region ? <span className="hint"> · {selected.region}</span> : null}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onChange(null);
              setQuery("");
            }}
          >
            غيّر المدينة
          </button>
        </div>
        {unavailableNote && (
          <p className="form-error" role="alert">
            {unavailableNote}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="form-block">
      <label className="label" htmlFor={id}>
        مدينتك
      </label>
      <input
        id={id}
        className="input"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="اكتب اسم المدينة، مثل: جازان"
        autoComplete="off"
        aria-describedby={`${id}-list`}
        enterKeyHint="search"
      />
      <ul id={`${id}-list`} className="co-city-list" aria-label="المدن المطابقة">
        {matches.slice(0, MAX_SHOWN).map((c) => (
          <li key={c.id}>
            <button type="button" className="co-city-opt" onClick={() => onChange(c.id)}>
              <span>{c.name_ar}</span>
              {c.region && <span className="hint">{c.region}</span>}
            </button>
          </li>
        ))}
      </ul>
      {matches.length === 0 && <p className="hint">ما لقينا مدينة بهذا الاسم. جرّب كتابة ثانية أو اختر الاستلام من المركز.</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
