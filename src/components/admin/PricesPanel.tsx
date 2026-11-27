"use client";

import { useState } from "react";
import { Corners } from "@/components/ui/Corners";
import type { GradeRow } from "@/lib/data/grades";
import { keyPackagePriceKey, type KeyPackageRow } from "@/lib/data/keys";
import { tasfiyaPriceKey, type TasfiyaOffer } from "@/lib/data/tasfiya";
import { usePriceOverrides } from "@/lib/demo/hooks";
import { setPrice } from "@/lib/demo/prices";
import { formatYearRange } from "@/lib/format";
import { formatSar, sarToHalalas } from "@/lib/money";

/** حقل سعر واحد: الأساسي من src/data/، والتعديل الحالي، و«حفظ» و«رجوع للأساسي» */
function PriceRow({ id, label, priceKey, base }: { id: string; label: string; priceKey: string; base: number | null }) {
  const overrides = usePriceOverrides();
  const current = overrides[priceKey];
  const [text, setText] = useState("");
  const value = Number(text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
  const valid = text.trim() !== "" && Number.isFinite(value) && value > 0;

  return (
    <div className="price-row">
      <div className="price-row-name">
        <label htmlFor={id}>{label}</label>
        <span className="hint" style={{ marginTop: 0 }}>
          الأساسي: {base !== null ? <span className="t-data">{formatSar(base)} ر.س</span> : "بعد الفحص"}
          {current !== undefined && (
            <>
              {"، "}المعروض الحين: <b className="t-data">{formatSar(current)} ر.س</b>
            </>
          )}
        </span>
      </div>
      <div className="price-row-edit">
        <input
          id={id}
          className="input ltr-input"
          inputMode="decimal"
          placeholder={current !== undefined ? String(current / 100) : base !== null ? String(base / 100) : "مثل 450"}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="button"
          className="btn btn-primary"
          aria-disabled={!valid}
          onClick={() => {
            if (!valid) return;
            void setPrice(priceKey, sarToHalalas(value));
            setText("");
          }}
        >
          حفظ
        </button>
        {current !== undefined && (
          <button type="button" className="btn btn-ghost" onClick={() => void setPrice(priceKey, null)}>
            رجوع للأساسي
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * «الأسعار» للمدير فقط: سعر باقة المفاتيح وأسعار التصفية بالجودتين. الحفظ يكتب في المخزن،
 * والموقع في النافذة الثانية يتحدث فوراً (حدث storage).
 */
export function PricesPanel({ keyPackage, offers, grades }: { keyPackage: KeyPackageRow; offers: TasfiyaOffer[]; grades: GradeRow[] }) {
  return (
    <div className="prices">
      <section className="blueprint prices-sec" aria-labelledby="prices-keys">
        <Corners />
        <h2 id="prices-keys" className="adm-h">
          باقة المفاتيح
        </h2>
        <PriceRow id="price-keys" label={keyPackage.name} priceKey={keyPackagePriceKey(keyPackage.slug)} base={keyPackage.price} />
      </section>
      <section className="blueprint prices-sec" aria-labelledby="prices-tasfiya">
        <Corners />
        <h2 id="prices-tasfiya" className="adm-h">
          عروض تصفية الكهرباء
        </h2>
        {offers.map((o) =>
          grades.map((g) => (
            <PriceRow
              key={`${o.slug}-${g.key}`}
              id={`price-${o.slug}-${g.key}`}
              label={`${o.title} ${formatYearRange(o.year_from, o.year_to)}، ${g.name}`}
              priceKey={tasfiyaPriceKey(o.slug, g.key)}
              base={o.prices[g.key]}
            />
          )),
        )}
      </section>
      <p className="hint">التعديل تجريبي على هذا الجهاز فقط، والسعر الأساسي يتغير من src/data/ أو من لوحة التحكم الحقيقية لاحقاً.</p>
    </div>
  );
}
