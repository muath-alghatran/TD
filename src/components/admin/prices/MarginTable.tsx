"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { setCostAction } from "@/lib/actions/admin/prices";
import type { MarginReport, MarginRow } from "@/lib/db/admin/prices";
import { isMarginLow } from "@/lib/domain/pricing";
import { formatSar } from "@/lib/money";
import { halalasToInput, parseSarInput, PRICE_MESSAGES } from "@/lib/validation/admin/prices";
import { Chip } from "../kit/Chip";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { StatCard, StatGrid } from "../kit/StatCard";
import { useToast } from "../kit/Toast";
import { useAdminHref } from "../shell/AdminHref";
import { PRICE_TYPE_LABELS, percentText, priceText } from "./format";

/** سعر الشراء لصف: عرض وتعديل بتأكيد (set_cost)، والتراجع في الإشعار */
function CostCell({ row }: { row: MarginRow }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(halalasToInput(row.cost));
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<{ halalas: number | null } | null>(null);
  const label = `${row.name}${row.grade_name ? ` · ${row.grade_name}` : ""}${row.generation_name ? ` · ${row.generation_name}` : ""}`;

  function review(event: FormEvent) {
    event.preventDefault();
    const parsed = parseSarInput(value);
    if (!parsed.ok) return setError(parsed.reason === "max" ? PRICE_MESSAGES.price_max : PRICE_MESSAGES.cost);
    if (parsed.halalas === row.cost) return setError(PRICE_MESSAGES.nothing);
    setError(null);
    setNext({ halalas: parsed.halalas });
  }

  async function save(): Promise<string | null> {
    if (!next) return null;
    const previous = row.cost;
    const result = await setCostAction({ price_id: row.price_id, cost: next.halalas });
    if (!result.ok) return result.error;
    toast.show({
      message: `انحفظ سعر شراء ${label}: ${priceText(next.halalas)}`,
      tone: "success",
      undo: {
        onUndo: async () => {
          const back = await setCostAction({ price_id: row.price_id, cost: previous });
          toast.show(back.ok ? { message: "رجع سعر الشراء لما كان عليه" } : { message: back.error, tone: "error" });
          router.refresh();
        },
      },
    });
    setNext(null);
    setEditing(false);
    router.refresh();
    return null;
  }

  return (
    <div className="adm-pc is-compact">
      {editing ? (
        <form className="adm-pc-form" onSubmit={review} noValidate>
          <Field label="سعر الشراء بالريال" error={error} hint="فارغ = بلا تكلفة">
            {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" autoFocus value={value} onChange={(e) => setValue(e.target.value)} />}
          </Field>
          <div className="adm-pc-actions">
            <button type="submit" className="btn btn-primary btn-sm">
              راجع التغيير
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
              ألغِ
            </button>
          </div>
        </form>
      ) : (
        <div className="adm-pc-view">
          <strong className={`adm-pc-price${row.cost == null ? " is-empty" : ""}`}>{row.cost == null ? "بلا تكلفة" : priceText(row.cost)}</strong>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setValue(halalasToInput(row.cost));
              setError(null);
              setEditing(true);
            }}
            aria-label={`عدّل سعر شراء ${label}`}
          >
            عدّل
          </button>
        </div>
      )}
      {next ? (
        <ConfirmDialog
          open
          onClose={() => setNext(null)}
          title={`حفظ سعر شراء ${label}`}
          details={[`سعر الشراء: ${priceText(row.cost)} ← ${priceText(next.halalas)}`, "يراه القائد وحده، ولا يظهر للمشرف ولا للعميل", "يدخل في حساب الهامش وتنبيهه"]}
          confirmLabel="احفظ سعر الشراء"
          onConfirm={save}
        />
      ) : null}
    </div>
  );
}

/**
 * التكلفة والهامش (برومت v3.0 §5.4، والقرار 5): سعر الشراء لكل صف سعر في جدول مستقل للقائد وحده، ومعه
 * الهامش (السعر مقابل التكلفة). الصف تحت حد التنبيه يُعلَّم، والحد يتغير من الإعدادات. لا تمس الأسعار طلباً
 * معتمداً: يبقى بسعره المثبّت وقت الاعتماد.
 */
export function MarginTable({ report }: { report: MarginReport }) {
  const href = useAdminHref();
  const threshold = report.threshold;
  const lowOf = (r: MarginRow) => isMarginLow(r.price, r.cost, threshold);
  const stats = useMemo(() => {
    const priced = report.rows.filter((r) => r.price !== null);
    const withCost = priced.filter((r) => r.cost !== null);
    const margins = withCost.map((r) => r.margin_percent).filter((m): m is number => m !== null);
    return {
      priced: priced.length,
      noCost: priced.length - withCost.length,
      low: report.rows.filter(lowOf).length,
      average: margins.length > 0 ? margins.reduce((a, b) => a + b, 0) / margins.length : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report.rows, threshold]);

  const columns = useMemo<DataTableColumn<MarginRow>[]>(
    () => [
      {
        key: "name",
        header: "البند",
        card: "title",
        sortValue: (r) => r.name,
        cell: (r) => (
          <>
            <strong>{r.name}</strong>
            <span className="adm-pc-sub">
              {[PRICE_TYPE_LABELS[r.item_type], r.context !== PRICE_TYPE_LABELS[r.item_type] ? r.context : null, r.grade_name, r.generation_name].filter(Boolean).join(" · ")}
            </span>
          </>
        ),
      },
      { key: "price", header: "السعر", card: "meta", numeric: true, sortValue: (r) => r.price, cell: (r) => priceText(r.price) },
      { key: "cost", header: "سعر الشراء", card: "meta", cell: (r) => <CostCell row={r} /> },
      {
        key: "margin",
        header: "الهامش",
        card: "badge",
        numeric: true,
        sortValue: (r) => r.margin_percent,
        cell: (r) =>
          lowOf(r) ? (
            <Chip tone="live" icon="alertTriangle">
              {percentText(r.margin_percent)} منخفض
            </Chip>
          ) : r.margin_percent !== null && r.price !== null && r.cost !== null ? (
            <span title={`ربح ${formatSar(r.price - r.cost)} ر.س`}>{percentText(r.margin_percent)}</span>
          ) : (
            <span className="muted">—</span>
          ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [threshold],
  );

  return (
    <>
      <StatGrid label="ملخص الهامش">
        <StatCard label="بنود مسعّرة" value={stats.priced} />
        <StatCard label="بلا سعر شراء" value={stats.noCost} />
        <StatCard label="هامش منخفض" value={threshold === null ? null : stats.low} tone={stats.low > 0 ? "live" : "default"} hint={threshold === null ? "ما تحدد حد للتنبيه" : `تحت ${percentText(threshold)}`} />
        <StatCard label="متوسط الهامش" value={stats.average === null ? null : percentText(stats.average)} />
      </StatGrid>
      <p className="hint adm-pr-note">
        حد تنبيه الهامش {threshold === null ? "غير محدد" : percentText(threshold)}، ويتغير من{" "}
        <Link href={href("/settings")} className="adm-pr-link">
          الإعدادات
        </Link>
        . الطلب المعتمد يبقى بسعره المثبّت وقت الاعتماد ولو تغيّر السعر هنا.
      </p>
      <DataTable
        id="prices-margin"
        caption="التكلفة والهامش"
        rows={report.rows}
        rowKey={(r) => r.price_id}
        columns={columns}
        rowTone={(r) => (lowOf(r) ? "live" : null)}
        filters={[
          {
            key: "type",
            label: "النوع",
            chips: (Object.keys(PRICE_TYPE_LABELS) as (keyof typeof PRICE_TYPE_LABELS)[]).map((k) => ({ key: k, label: PRICE_TYPE_LABELS[k], test: (r: MarginRow) => r.item_type === k })),
          },
          {
            key: "state",
            label: "الحالة",
            chips: [
              { key: "low", label: "هامش منخفض", test: lowOf },
              { key: "nocost", label: "بلا سعر شراء", test: (r: MarginRow) => r.price !== null && r.cost === null },
            ],
          },
        ]}
        search={{ label: "ابحث عن بند", placeholder: "دينمو، مساعدات…", match: (r, q) => `${r.name} ${r.context}`.toLowerCase().includes(q) }}
        empty={
          <EmptyState icon="barChart" title="ما فيه بنود مسعّرة">
            لما تحط أسعاراً من «القطع» و«شغل اليد» تظهر هنا، وتحط سعر الشراء لكل بند ليحسب الهامش.
          </EmptyState>
        }
      />
    </>
  );
}
