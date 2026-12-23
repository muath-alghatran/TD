"use client";

import type { ReactNode } from "react";
import { WEEKDAY_NAMES } from "@/lib/domain/working-hours";
import { parseNumberInput } from "@/lib/validation/admin/settings";
import { Field } from "../kit/Field";
import type { FieldErrors } from "./GroupCard";

/** حقل نص أو رقم بعنوان وتلميح وخطأ تحته */
export function TextInput({
  label,
  value,
  onChange,
  error,
  hint,
  optional,
  maxLength,
  ltr,
  inputMode,
  placeholder,
}: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  maxLength?: number;
  /** رقم أو رابط أو معرّف: يُكتب من اليسار */
  ltr?: boolean;
  inputMode?: "numeric" | "decimal" | "tel" | "url" | "text";
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional}>
      {(p) => (
        <input
          {...p}
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={maxLength}
          dir={ltr ? "ltr" : undefined}
          inputMode={inputMode}
          autoComplete="off"
          placeholder={placeholder}
        />
      )}
    </Field>
  );
}

/** خانة تفعيل بصف 44px وتلميح يقول ما يصير عند التفعيل */
export function Toggle({ label, hint, checked, onChange }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="adm-set-toggle">
      <label className="adm-check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {hint ? <p className="hint adm-set-toggle-hint">{hint}</p> : null}
    </div>
  );
}

/** عدد من نص الحقل: فارغ مسموح (null) أو مطلوب، وغير الرقم خطأ تحت الحقل */
export function readNumber(text: string, path: string, errors: FieldErrors, opts: { required?: boolean } = {}): number | null {
  const n = parseNumberInput(text);
  if (n === null) {
    if (opts.required) errors[path] = "هذا الحقل مطلوب";
    return null;
  }
  if (Number.isNaN(n)) {
    errors[path] = "اكتب رقماً: أرقام فقط";
    return null;
  }
  return n;
}

export interface HoursDraft {
  closed: number[];
  periods: { key: string; name: string; from: string; to: string }[];
}

export function hoursDraft(value: { closed_weekdays: number[]; periods: { key: string; name: string; from: string; to: string }[] }): HoursDraft {
  return { closed: [...value.closed_weekdays], periods: value.periods.map((p) => ({ ...p })) };
}

export function hoursValue(draft: HoursDraft) {
  return { closed_weekdays: draft.closed, periods: draft.periods };
}

/** محرر الدوام: أيام الإجازة، وفترات من/إلى (حتى 4) */
export function HoursEditor({
  idPrefix,
  legend,
  draft,
  onChange,
  errors,
  errorPrefix,
}: {
  idPrefix: string;
  legend: string;
  draft: HoursDraft;
  onChange: (next: HoursDraft) => void;
  errors: FieldErrors;
  /** مسار الخطأ لهذا الدوام في المخطط («hours.hours»، «agent_hours») */
  errorPrefix: string;
}) {
  const toggleDay = (day: number) =>
    onChange({ ...draft, closed: draft.closed.includes(day) ? draft.closed.filter((d) => d !== day) : [...draft.closed, day] });
  const setPeriod = (i: number, patch: Partial<HoursDraft["periods"][number]>) =>
    onChange({ ...draft, periods: draft.periods.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const addPeriod = () => {
    const taken = new Set(draft.periods.map((p) => p.key));
    let n = draft.periods.length + 1;
    while (taken.has(`p${n}`)) n += 1;
    onChange({ ...draft, periods: [...draft.periods, { key: `p${n}`, name: `الفترة ${n}`, from: "09:00", to: "12:00" }] });
  };
  return (
    <fieldset className="adm-set-fieldset">
      <legend>{legend}</legend>
      <div className="adm-set-days" role="group" aria-label="أيام الإجازة الأسبوعية">
        {WEEKDAY_NAMES.map((name, day) => (
          <label key={day} className="adm-check">
            <input type="checkbox" checked={draft.closed.includes(day)} onChange={() => toggleDay(day)} />
            <span>{name}</span>
          </label>
        ))}
      </div>
      <p className="hint">الأيام المعلَّمة إجازة أسبوعية (المركز مغلق).</p>
      {draft.periods.length === 0 ? <p className="hint">بلا فترات: المركز يُعد مغلقاً كل الأيام. أضف فترة.</p> : null}
      <ul className="adm-set-periods" aria-label="فترات الدوام">
        {draft.periods.map((p, i) => (
          <li key={p.key} className="adm-set-period">
            <TextInput label="اسم الفترة" value={p.name} onChange={(v) => setPeriod(i, { name: v })} maxLength={40} error={errors[`${errorPrefix}.periods.${i}.name`]} />
            <TextInput label="من" value={p.from} onChange={(v) => setPeriod(i, { from: v })} ltr inputMode="numeric" placeholder="09:00" error={errors[`${errorPrefix}.periods.${i}.from`]} />
            <TextInput label="إلى" value={p.to} onChange={(v) => setPeriod(i, { to: v })} ltr inputMode="numeric" placeholder="12:00" error={errors[`${errorPrefix}.periods.${i}.to`]} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange({ ...draft, periods: draft.periods.filter((_, k) => k !== i) })} aria-label={`احذف ${p.name || "الفترة"}`}>
              احذف
            </button>
          </li>
        ))}
      </ul>
      {errors[errorPrefix] ? <p className="form-error">{errors[errorPrefix]}</p> : null}
      {draft.periods.length < 4 ? (
        <button type="button" className="btn btn-secondary btn-sm" id={`${idPrefix}-add`} onClick={addPeriod}>
          أضف فترة
        </button>
      ) : null}
    </fieldset>
  );
}
