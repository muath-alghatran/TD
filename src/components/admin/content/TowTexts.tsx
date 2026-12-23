"use client";

import { useState, useTransition } from "react";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { saveTowAction } from "@/lib/actions/admin/content";
import { MAX_TOW_TEXT } from "@/lib/validation/admin/content";

export interface TowValues {
  tow_policy: string;
  tow_scope: string;
  tow_excludes: string;
}

/**
 * نصوص السطحة الثلاثة (site.tow_policy وtow_scope وtow_excludes): تظهر في صفحة السطحة وفي أسئلة الدعم
 * ({tow_policy} و{tow_scope} في الأجوبة). الحفظ يحدّث الموقع خلال ثوانٍ، والنسخة السابقة في «سجل التعديلات».
 */
export function TowTexts({ initial }: { initial: TowValues }) {
  const toast = useToast();
  const [saved, setSaved] = useState<TowValues>(initial);
  const [values, setValues] = useState<TowValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = (Object.keys(values) as (keyof TowValues)[]).some((k) => values[k] !== saved[k]);

  function set(key: keyof TowValues, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || !dirty) return;
    setError(null);
    start(async () => {
      const res = await saveTowAction(values);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const next = { tow_policy: res.tow.tow_policy, tow_scope: res.tow.tow_scope, tow_excludes: res.tow.tow_excludes };
      setSaved(next);
      setValues(next);
      toast.show({ message: "انحفظت نصوص السطحة وتحدّث الموقع", tone: "success" });
    });
  }

  return (
    <form className="adm-cnt-form adm-cnt-card" onSubmit={submit} noValidate>
      <Field label="سياسة السطحة" required hint="مين يتحمل كم من قيمتها ومتى. تظهر في الدعم وصفحة الطلب">
        {(p) => <textarea {...p} className="textarea" rows={3} maxLength={MAX_TOW_TEXT} value={values.tow_policy} onChange={(e) => set("tow_policy", e.target.value)} />}
      </Field>
      <Field label="نطاق السطحة" required hint="الحالات اللي نغطيها بالسطحة">
        {(p) => <textarea {...p} className="textarea" rows={3} maxLength={MAX_TOW_TEXT} value={values.tow_scope} onChange={(e) => set("tow_scope", e.target.value)} />}
      </Field>
      <Field label="المستثنى من السطحة" required hint="الحالات اللي ما نغطيها">
        {(p) => <textarea {...p} className="textarea" rows={3} maxLength={MAX_TOW_TEXT} value={values.tow_excludes} onChange={(e) => set("tow_excludes", e.target.value)} />}
      </Field>
      {error ? (
        <p className="adm-cnt-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="adm-cnt-btns">
        <button type="submit" className="btn btn-primary" disabled={!dirty || pending} aria-busy={pending || undefined}>
          {pending ? "جارٍ الحفظ…" : "احفظ نصوص السطحة"}
        </button>
        {dirty ? (
          <button type="button" className="btn btn-secondary" onClick={() => setValues(saved)} disabled={pending}>
            ارجع للمحفوظ
          </button>
        ) : null}
      </div>
    </form>
  );
}
