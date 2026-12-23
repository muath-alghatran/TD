"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { setWarrantyAction } from "@/lib/actions/admin/prices";
import type { WarrantyRow, WarrantyTable as WarrantyData } from "@/lib/db/admin/prices";
import { parseMonthsInput, PRICE_MESSAGES } from "@/lib/validation/admin/prices";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { monthsText } from "./format";

function WarrantyCell({ row, grade, gradeName }: { row: WarrantyRow; grade: string; gradeName: string }) {
  const router = useRouter();
  const toast = useToast();
  const current = row.months[grade] ?? null;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(current === null ? "" : String(current));
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<{ months: number | null } | null>(null);
  const label = `${row.category_name} · ${gradeName}`;

  function review(event: FormEvent) {
    event.preventDefault();
    const parsed = parseMonthsInput(value);
    if (!parsed.ok) return setError(PRICE_MESSAGES.warranty);
    if (parsed.months === current) return setError(PRICE_MESSAGES.nothing);
    setError(null);
    setNext({ months: parsed.months });
  }

  async function save(): Promise<string | null> {
    if (!next) return null;
    const previous = current;
    const result = await setWarrantyAction({ category_key: row.category_key, grade_key: grade, months: next.months });
    if (!result.ok) return result.error;
    toast.show({
      message: `انحفظ ضمان ${label}: ${monthsText(next.months)}`,
      tone: "success",
      undo: {
        onUndo: async () => {
          const back = await setWarrantyAction({ category_key: row.category_key, grade_key: grade, months: previous });
          toast.show(back.ok ? { message: "رجع الضمان لما كان عليه" } : { message: back.error, tone: "error" });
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
          <Field label="المدة بالأشهر" error={error} hint="فارغ = غير محددة">
            {(p) => <input {...p} className="input" inputMode="numeric" dir="ltr" autoComplete="off" autoFocus value={value} onChange={(e) => setValue(e.target.value)} />}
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
          <strong className={`adm-pc-price${current === null ? " is-empty" : ""}`}>{monthsText(current)}</strong>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setValue(current === null ? "" : String(current));
              setError(null);
              setEditing(true);
            }}
            aria-label={`عدّل ضمان ${label}`}
          >
            عدّل
          </button>
        </div>
      )}
      {next ? (
        <ConfirmDialog
          open
          onClose={() => setNext(null)}
          title={`حفظ ضمان ${label}`}
          details={[`الضمان: ${monthsText(current)} ← ${monthsText(next.months)}`, "يسري على القطع الجديدة من هذه الفئة والجودة، ويظهر في الموقع خلال ثوانٍ", "الطلبات المعتمدة تبقى بضمانها المثبّت"]}
          confirmLabel="احفظ الضمان"
          onConfirm={save}
        />
      ) : null}
    </div>
  );
}

/**
 * جدول الضمان (برومت v3.0 §5.4، للقائد وحده): مدة كل فئة قطع لكل جودة (warranty_rules). الضمان يشمل
 * التركيب عندنا، والمدة غير المحددة تُعرض للعميل «تتحدد مع تأكيد السعر». سعر القطعة نفسه يقدر يحمل
 * ضماناً خاصاً من صفحتها.
 */
export function WarrantyTable({ table }: { table: WarrantyData }) {
  const columns = useMemo<DataTableColumn<WarrantyRow>[]>(
    () => [
      {
        key: "category",
        header: "الفئة",
        card: "title",
        sortValue: (r) => r.category_name,
        cell: (r) => (
          <>
            <strong>{r.category_name}</strong>
            {r.system_name ? <span className="adm-pc-sub">{r.system_name}</span> : null}
          </>
        ),
      },
      ...table.grades.map<DataTableColumn<WarrantyRow>>((g) => ({
        key: `grade-${g.key}`,
        header: g.name,
        card: "meta",
        cell: (r) => <WarrantyCell row={r} grade={g.key} gradeName={g.name} />,
      })),
    ],
    [table.grades],
  );
  return (
    <DataTable
      id="prices-warranty"
      caption="مدد الضمان"
      rows={table.rows}
      rowKey={(r) => r.category_key}
      columns={columns}
      search={{ label: "ابحث عن فئة", match: (r, q) => r.category_name.toLowerCase().includes(q) }}
      empty={
        <EmptyState icon="shield" title="ما فيه فئات قطع">
          الفئات تنضاف من «الكتالوج»، وبعدها تحدد مدة ضمانها لكل جودة.
        </EmptyState>
      }
    />
  );
}
