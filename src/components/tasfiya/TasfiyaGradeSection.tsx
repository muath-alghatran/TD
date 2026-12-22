"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import type { GradeKey, GradeRow } from "@/lib/data/grades";
import { PRICE_AFTER_CONFIRM } from "@/lib/data/services";
import type { TasfiyaOffer, TasfiyaPartRow } from "@/lib/data/tasfiya";
import type { WarrantyRuleRow } from "@/lib/data/warranty";
import { WARRANTY_PENDING_LINE, warrantyLabel, warrantyMonthsFor } from "@/lib/data/warranty";
import { formatSar } from "@/lib/money";

/**
 * مفتاح الجودة في صفحة العرض: يغيّر السعر (سعر العرض لكل جودة من جدول الأسعار الذي يضعه القائد، وما
 * لا سعر له «السعر بعد التأكيد»)، وجودة القطع الجديدة ومدة ضمانها (من جدول الضمان فقط)، ويحمل الجودة
 * إلى طلب العرض في /booking. السعر نهائي للعميل، ومعه «شامل الضريبة» ما دام التسجيل سارياً.
 */
export function TasfiyaGradeSection({
  offer,
  grades,
  parts,
  rules,
  whatsappHref,
  vatNote = null,
}: {
  offer: TasfiyaOffer;
  grades: GradeRow[];
  parts: TasfiyaPartRow[];
  rules: WarrantyRuleRow[];
  whatsappHref: string;
  /** «شامل الضريبة» ما دام التسجيل سارياً، وإلا null */
  vatNote?: string | null;
}) {
  const [grade, setGrade] = useState<GradeKey>(grades[0]?.key ?? "agency");
  const price = offer.prices[grade] ?? null;
  const gradeName = grades.find((g) => g.key === grade)?.name ?? "";

  return (
    <>
      <section className="card grade-box" aria-label="الجودة والسعر">
        <Choice
          legend="الجودة"
          name="grade"
          options={grades.map((g) => ({ value: g.key, label: g.name }))}
          value={grade}
          onChange={setGrade}
        />
        <div className="grade-price" aria-live="polite">
          {price === null ? (
            <>
              <span className="pkg-amount pkg-amount-pending">{PRICE_AFTER_CONFIRM}</span>
              <p className="hint">نفحص السيارة أول، ونأكد معك اللي يحتاج تبديل والسعر قبل أي شغل.</p>
            </>
          ) : (
            <div className="pkg-price-row">
              <span className="pkg-amount">
                <b className="t-data">{formatSar(price)}</b> ر.س
              </span>{" "}
              <span className="tag tag-outline">سعر شامل ثابت</span>
              {vatNote && <span className="pkg-vat">{vatNote}</span>}
            </div>
          )}
        </div>
      </section>

      <section style={{ marginTop: 28 }} aria-labelledby="parts-title">
        <h2 id="parts-title" className="sec-title">
          القطع الجديدة
        </h2>
        <ul className="card line-list" style={{ marginTop: 12 }}>
          {parts.map((part) => {
            const months = warrantyMonthsFor(rules, part.category_key, grade);
            return (
              <li key={part.key} className="line-item">
                <span className="line-main">
                  <b>{part.name}</b>{" "}
                  <span className="line-note">{part.note}</span>
                </span>{" "}
                <span className="line-side">
                  <span className="tag tag-neutral">{gradeName}</span>{" "}
                  {months !== null && <span className="line-war">{warrantyLabel(months)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="hint" style={{ marginTop: 8 }}>
          الضمان مكتوب ويشمل القطعة والتركيب عندنا.
          {/* المدة مكتوبة جنب كل قطعة حين تتحدد، وإلا سطر واحد هنا */}
          {parts.some((part) => warrantyMonthsFor(rules, part.category_key, grade) === null) && <> {WARRANTY_PENDING_LINE}.</>}
        </p>
      </section>

      <ActionBar>
        <Link href={`/booking?package=${offer.slug}&grade=${grade}`} className="btn btn-primary btn-lg">
          <Icon name="calendarCheck" size={20} />
          اطلب العرض
        </Link>
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-lg">
          <Icon name="messageCircle" size={20} />
          اسأل على واتساب
        </a>
      </ActionBar>
    </>
  );
}
