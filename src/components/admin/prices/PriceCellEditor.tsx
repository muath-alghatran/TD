"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { setPriceAction } from "@/lib/actions/admin/prices";
import type { PriceItemTypeInput } from "@/lib/validation/admin/prices";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { Field } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { availabilityText, monthsText, priceText, warrantyLine } from "./format";
import { draftOf, readDraft, savedSummary, type DraftErrors, type PriceCellValues, type PriceChange, type PriceDraft, type PriceFieldsShown } from "./edit-model";
import type { PriceValuesInput } from "@/lib/validation/admin/prices";

export interface PriceTarget {
  item_type: PriceItemTypeInput;
  item_ref: string;
  grade: string | null;
  /** null = السعر العام */
  generation_id: string | null;
}

interface Pending {
  values: PriceValuesInput;
  previous: PriceValuesInput;
  changes: PriceChange[];
}

/**
 * خانة سعر قابلة للتعديل (برومت v3.0 §5.4): السعر والضمان والتوفر كما يراها العميل، وزر «عدّل» يفتح
 * حقولها مكانها. «راجع التغيير» يفتح تأكيداً يعرض القديم والجديد، والحفظ يمر بـ setPriceAction (القائد
 * وحده: الخادم والقاعدة يرفضان غيره)، والإشعار بعده فيه «تراجع» يعيد القيم السابقة. الموقع يتحدث بعد
 * الكتابة بوسم الأسعار، وهذه الصفحة بـrouter.refresh().
 */
export function PriceCellEditor({
  target,
  label,
  current,
  defaultWarranty = null,
  fields,
  compact = false,
  extraNote,
}: {
  target: PriceTarget;
  /** يسمّي الخانة في الأزرار والتأكيد: «دينمو · وكالة» */
  label: string;
  current: PriceCellValues;
  /** مدة جدول الضمان للفئة والجودة: تسري إن لم يُكتب ضمان هنا */
  defaultWarranty?: number | null;
  fields: PriceFieldsShown;
  compact?: boolean;
  /** سطر ثابت تحت الخانة (مثل عدد التخصيصات) */
  extraNote?: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PriceDraft>(() => draftOf(current));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  function open() {
    setDraft(draftOf(current));
    setErrors({});
    setMessage(null);
    setEditing(true);
  }

  function close() {
    setEditing(false);
    setPending(null);
    requestAnimationFrame(() => opener.current?.focus());
  }

  function review(event: FormEvent) {
    event.preventDefault();
    const result = readDraft(draft, current, fields);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    if (result.changes.length === 0) {
      setMessage("ما تغيّر شيء");
      return;
    }
    setMessage(null);
    setPending({ values: result.values, previous: result.previous, changes: result.changes });
  }

  async function save(): Promise<string | null> {
    if (!pending) return null;
    const { values, previous, changes } = pending;
    const result = await setPriceAction({ ...target, values });
    if (!result.ok) return result.error;
    toast.show({
      message: `انحفظ ${label}: ${savedSummary(changes)}`,
      tone: "success",
      undo: {
        onUndo: async () => {
          const back = await setPriceAction({ ...target, values: previous });
          toast.show(back.ok ? { message: `رجع ${label} لما كان عليه` } : { message: back.error, tone: "error" });
          router.refresh();
        },
      },
    });
    setEditing(false);
    setPending(null);
    router.refresh();
    return null;
  }

  const warranty = warrantyLine(current.warranty_months, defaultWarranty);

  return (
    <div className={`adm-pc${compact ? " is-compact" : ""}`}>
      {editing ? (
        <form className="adm-pc-form" onSubmit={review} noValidate>
          <Field label="السعر بالريال" error={errors.price} hint="فارغ = السعر بعد التأكيد">
            {(p) => (
              <input
                {...p}
                className="input"
                inputMode="decimal"
                dir="ltr"
                autoComplete="off"
                autoFocus
                value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value })}
              />
            )}
          </Field>
          {fields.warranty ? (
            <Field label="الضمان بالأشهر" error={errors.warranty} hint={defaultWarranty != null ? `فارغ = حسب الجدول (${monthsText(defaultWarranty)})` : "فارغ = حسب جدول الضمان"}>
              {(p) => (
                <input {...p} className="input" inputMode="numeric" dir="ltr" autoComplete="off" value={draft.warranty} onChange={(e) => setDraft({ ...draft, warranty: e.target.value })} />
              )}
            </Field>
          ) : null}
          {fields.availability ? (
            <Field label="التوفر">
              {(p) => (
                <select {...p} className="input" value={draft.available} onChange={(e) => setDraft({ ...draft, available: e.target.value as PriceDraft["available"] })}>
                  <option value="">يتأكد مع السعر</option>
                  <option value="true">{availabilityText(true)}</option>
                  <option value="false">{availabilityText(false)}</option>
                </select>
              )}
            </Field>
          ) : null}
          {message ? (
            <p className="hint" role="status">
              {message}
            </p>
          ) : null}
          <div className="adm-pc-actions">
            <button type="submit" className="btn btn-primary btn-sm">
              راجع التغيير
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={close}>
              ألغِ
            </button>
          </div>
        </form>
      ) : (
        <div className="adm-pc-view">
          <div className="adm-pc-main">
            <strong className={`adm-pc-price${current.price == null ? " is-empty" : ""}`}>{priceText(current.price)}</strong>
            {fields.warranty && warranty ? <span className="adm-pc-sub">{warranty}</span> : null}
            {fields.availability ? <span className="adm-pc-sub">{availabilityText(current.available)}</span> : null}
            {extraNote ? <span className="adm-pc-sub">{extraNote}</span> : null}
          </div>
          <button ref={opener} type="button" className="btn btn-ghost btn-sm" onClick={open} aria-label={`عدّل سعر ${label}`}>
            عدّل
          </button>
        </div>
      )}
      {pending ? (
        <ConfirmDialog
          open
          onClose={() => setPending(null)}
          title={`حفظ سعر ${label}`}
          details={[
            ...pending.changes.map((c) => (
              <span key={c.field}>
                {c.label}: {c.from} ← {c.to}
              </span>
            )),
            "يظهر التغيير في الموقع خلال ثوانٍ",
            "الطلبات المعتمدة قبل الآن تبقى بسعرها المثبّت",
          ]}
          confirmLabel="احفظ التغيير"
          onConfirm={save}
        />
      ) : null}
    </div>
  );
}
