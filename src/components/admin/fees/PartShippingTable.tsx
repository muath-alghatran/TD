"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { savePartShippingAction } from "@/lib/actions/admin/fees";
import type { PartShipView } from "@/lib/db/admin/fees";
import type { ShipPolicy } from "@/lib/domain/shipping";
import { FEE_MESSAGES, MAX_BOX_KG, MAX_DIMENSION_CM, parsePositiveDecimal } from "@/lib/validation/admin/fees";
import { Chip } from "../kit/Chip";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { Dialog } from "../kit/Dialog";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { boxText, SHIP_POLICIES, SHIP_POLICY_HINT, SHIP_POLICY_LABEL } from "./format";

interface Draft {
  l: string;
  w: string;
  h: string;
  weight: string;
  policy: ShipPolicy;
  separate: boolean;
  approval: boolean;
}

function draftOf(part: PartShipView): Draft {
  const b = part.default_box;
  return {
    l: b ? String(b.l) : "",
    w: b ? String(b.w) : "",
    h: b ? String(b.h) : "",
    weight: b ? String(b.weight_kg) : "",
    policy: part.ship_policy,
    separate: part.separate_carton,
    approval: part.carrier_approval_required,
  };
}

function Editor({ part, onClose }: { part: PartShipView; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => draftOf(part));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [review, setReview] = useState<{ box: { l: number; w: number; h: number; weight_kg: number } | null } | null>(null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  function submit(event: FormEvent) {
    event.preventDefault();
    const filled = [draft.l, draft.w, draft.h, draft.weight].filter((v) => v.trim() !== "").length;
    const next: Record<string, string> = {};
    let box: { l: number; w: number; h: number; weight_kg: number } | null = null;
    if (filled > 0) {
      const l = parsePositiveDecimal(draft.l, MAX_DIMENSION_CM);
      const w = parsePositiveDecimal(draft.w, MAX_DIMENSION_CM);
      const h = parsePositiveDecimal(draft.h, MAX_DIMENSION_CM);
      const kg = parsePositiveDecimal(draft.weight, MAX_BOX_KG);
      if (filled < 4) next.box = FEE_MESSAGES.box_all;
      if (draft.l.trim() !== "" && l === null) next.l = FEE_MESSAGES.dimension;
      if (draft.w.trim() !== "" && w === null) next.w = FEE_MESSAGES.dimension;
      if (draft.h.trim() !== "" && h === null) next.h = FEE_MESSAGES.dimension;
      if (draft.weight.trim() !== "" && kg === null) next.weight = FEE_MESSAGES.dimension;
      if (Object.keys(next).length === 0 && l && w && h && kg) box = { l, w, h, weight_kg: kg };
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setReview({ box });
  }

  async function save(): Promise<string | null> {
    if (!review) return null;
    const result = await savePartShippingAction({
      key: part.key,
      ship_policy: draft.policy,
      separate_carton: draft.separate,
      carrier_approval_required: draft.approval,
      default_box: review.box ? { l: review.box.l, w: review.box.w, h: review.box.h, weight_kg: review.box.weight_kg } : null,
    });
    if (!result.ok) return result.error;
    toast.show({ message: `انحفظ شحن ${part.name}`, tone: "success" });
    onClose();
    router.refresh();
    return null;
  }

  const changes: string[] = [];
  if (review) {
    if (boxText(review.box) !== boxText(part.default_box)) changes.push(`الكرتون: ${boxText(part.default_box)} ← ${boxText(review.box)}`);
    if (draft.policy !== part.ship_policy) changes.push(`المسار: ${SHIP_POLICY_LABEL[part.ship_policy]} ← ${SHIP_POLICY_LABEL[draft.policy]}`);
    if (draft.separate !== part.separate_carton) changes.push(draft.separate ? "يصير كرتوناً مستقلاً: ما يندمج مع غيره." : "يندمج مع باقي قطع السلة في كرتون واحد.");
    if (draft.approval !== part.carrier_approval_required) changes.push(draft.approval ? "يحتاج موافقة الناقل: التوصيل ممنوع لين ترفع العلامة." : "ما يحتاج موافقة الناقل.");
  }

  return (
    <>
      <form className="adm-fe-editor" onSubmit={submit} noValidate>
        <h2 className="adm-sec-title">
          شحن {part.name}
        </h2>
        <fieldset className="adm-fe-box-set">
          <legend className="label">الكرتون الافتراضي (قبل الوزن الفعلي)</legend>
          <div className="adm-fe-box">
            <Field label="الطول (سم)" error={errors.l}>
              {(p) => <input {...p} data-autofocus className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={draft.l} onChange={(e) => set({ l: e.target.value })} />}
            </Field>
            <Field label="العرض (سم)" error={errors.w}>
              {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={draft.w} onChange={(e) => set({ w: e.target.value })} />}
            </Field>
            <Field label="الارتفاع (سم)" error={errors.h}>
              {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={draft.h} onChange={(e) => set({ h: e.target.value })} />}
            </Field>
            <Field label="الوزن (كجم)" error={errors.weight}>
              {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={draft.weight} onChange={(e) => set({ weight: e.target.value })} />}
            </Field>
          </div>
          {errors.box ? <p className="form-error">{errors.box}</p> : <p className="hint">اتركها كلها فاضية إذا ما عندك كرتون: القطعة بلا كرتون ما تُحسب لها رسوم.</p>}
        </fieldset>

        <Field label="مسار الشحن" hint={SHIP_POLICY_HINT[draft.policy]}>
          {(p) => (
            <select {...p} className="select" value={draft.policy} onChange={(e) => set({ policy: e.target.value as ShipPolicy })}>
              {SHIP_POLICIES.map((s) => (
                <option key={s} value={s}>
                  {SHIP_POLICY_LABEL[s]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="adm-fe-flags">
          <label>
            <input type="checkbox" checked={draft.separate} onChange={(e) => set({ separate: e.target.checked })} />
            كرتون مستقل (ما يندمج مع غيره)
          </label>
          <label>
            <input type="checkbox" checked={draft.approval} onChange={(e) => set({ approval: e.target.checked })} />
            يحتاج موافقة الناقل كتابياً
          </label>
        </div>
        <div className="adm-fe-form-actions">
          <button type="submit" className="btn btn-primary">
            راجع التغيير
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            ألغِ
          </button>
        </div>
      </form>
      {review ? (
        <ConfirmDialog
          open
          onClose={() => setReview(null)}
          title={`حفظ شحن ${part.name}`}
          details={[...(changes.length > 0 ? changes : ["ما تغيّر شيء عن المحفوظ."]), "يتغير حساب رسوم الشحن والمنع في السلة والطلبات الجديدة فور الحفظ."]}
          confirmLabel="احفظ الشحن"
          onConfirm={save}
        />
      ) : null}
    </>
  );
}

export function PartShippingTable({ parts }: { parts: PartShipView[] }) {
  const [editing, setEditing] = useState<PartShipView | null>(null);
  const dialogTitle = useId();
  const columns: DataTableColumn<PartShipView>[] = [
    { key: "name", header: "النوع", card: "title", sortValue: (p) => p.name, cell: (p) => <span className="adm-xl-item">{p.name}</span> },
    { key: "category", header: "الفئة", card: "sub", cell: (p) => <span className="adm-xl-sub">{p.system_name ? `${p.system_name} · ` : ""}{p.category_name}</span> },
    { key: "box", header: "الكرتون", card: "meta", cell: (p) => <span className="num">{boxText(p.default_box)}</span> },
    {
      key: "policy",
      header: "المسار",
      card: "badge",
      cell: (p) => <Chip tone={p.ship_policy === "ship" ? "neutral" : "outline"}>{SHIP_POLICY_LABEL[p.ship_policy]}</Chip>,
    },
    {
      key: "flags",
      header: "أعلام",
      card: "meta",
      cell: (p) => (
        <span className="adm-fe-flagchips">
          {p.separate_carton ? <Chip tone="outline">كرتون مستقل</Chip> : null}
          {p.carrier_approval_required ? <Chip tone="wait">موافقة الناقل</Chip> : null}
          {!p.separate_carton && !p.carrier_approval_required ? <span className="adm-xl-sub">—</span> : null}
        </span>
      ),
    },
    {
      key: "edit",
      header: "تعديل",
      hideHeader: true,
      card: "action",
      cell: (p) => (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(p)} aria-label={`عدّل شحن ${p.name}`}>
          عدّل
        </button>
      ),
    },
  ];
  return (
    <>
      <DataTable
        id="fees-parts"
        caption="الكرتون الافتراضي وأعلام الشحن لكل نوع قطعة"
        rows={parts}
        rowKey={(p) => p.key}
        columns={columns}
        filters={[
          {
            key: "policy",
            label: "المسار",
            chips: [
              ...SHIP_POLICIES.map((s) => ({ key: s, label: SHIP_POLICY_LABEL[s], test: (p: PartShipView) => p.ship_policy === s })),
              { key: "nobox", label: "بلا كرتون", test: (p: PartShipView) => p.default_box === null },
            ],
          },
        ]}
        search={{ label: "ابحث في أنواع القطع", placeholder: "اسم القطعة أو فئتها", match: (p, q) => `${p.name} ${p.category_name} ${p.system_name ?? ""} ${p.key}`.toLowerCase().includes(q.toLowerCase()) }}
        empty={
          <EmptyState icon="package" title="ما فيه أنواع قطع" heading={3}>
            أنواع القطع تجي من الكتالوج. أضفها من قسم الكتالوج وبعدين حدّد كرتونها هنا.
          </EmptyState>
        }
      />
      <Dialog open={editing !== null} onClose={() => setEditing(null)} labelledBy={dialogTitle} className="adm-fe-dialog">
        {editing ? (
          <div role="group" aria-labelledby={dialogTitle}>
            <span id={dialogTitle} className="visually-hidden">
              تعديل شحن {editing.name}
            </span>
            <Editor part={editing} onClose={() => setEditing(null)} />
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
