"use client";

import { useRef, useState, useTransition } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { MESSAGE_VARIABLES, type MessageVariable } from "@/data/messages";
import { fillTemplate } from "@/lib/data/messages";
import { saveTemplateAction } from "@/lib/actions/admin/content";
import { MAX_TEMPLATE_BODY, TEMPLATE_PREVIEW_VALUES, unknownTemplateVariables } from "@/lib/validation/admin/content";

export interface TemplateItem {
  key: string;
  name: string;
  body: string;
}

const VARIABLE_HELP: Readonly<Record<MessageVariable, string>> = {
  name: "اسم العميل",
  service: "الخدمة أو القطع",
  date: "تاريخ الموعد",
  time: "وقت الموعد",
  amount: "المبلغ بالريال",
  paymentType: "كامل أو عربون",
};

function TemplateEditor({ item, onSaved }: { item: TemplateItem; onSaved: (next: TemplateItem) => void }) {
  const toast = useToast();
  const [name, setName] = useState(item.name);
  const [body, setBody] = useState(item.body);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);
  const unknown = unknownTemplateVariables(body);
  const dirty = name !== item.name || body !== item.body;

  function insert(variable: string) {
    const el = area.current;
    const token = `{${variable}}`;
    if (!el) {
      setBody((b) => b + token);
      return;
    }
    const from = el.selectionStart ?? body.length;
    const to = el.selectionEnd ?? body.length;
    const next = body.slice(0, from) + token + body.slice(to);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from + token.length, from + token.length);
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || !dirty) return;
    setError(null);
    start(async () => {
      const res = await saveTemplateAction({ key: item.key, name, body });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onSaved({ key: res.template.key, name: res.template.name, body: res.template.body });
      toast.show({ message: "انحفظ القالب، والرسائل الجاية تطلع به", tone: "success" });
    });
  }

  return (
    <form className="adm-cnt-form" onSubmit={submit} noValidate>
      <Field label="اسم القالب (يشوفه المشرف)" required>
        {(p) => <input {...p} className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="نص الرسالة" required error={unknown.length > 0 ? `متغيرات ما نعرفها: ${unknown.map((u) => `{${u}}`).join("، ")}` : null}>
        {(p) => (
          <textarea {...p} ref={area} className="textarea" rows={9} maxLength={MAX_TEMPLATE_BODY} value={body} onChange={(e) => setBody(e.target.value)} />
        )}
      </Field>
      <div className="adm-cnt-vars" role="group" aria-label="أدخل متغيراً في النص">
        {MESSAGE_VARIABLES.map((v) => (
          <button key={v} type="button" className="adm-cnt-var" onClick={() => insert(v)} title={VARIABLE_HELP[v]}>
            <code>{`{${v}}`}</code>
            <span>{VARIABLE_HELP[v]}</span>
          </button>
        ))}
      </div>
      <section className="adm-cnt-preview" aria-label="معاينة الرسالة">
        <h4 className="adm-cnt-h4">معاينة بقيم تجريبية</h4>
        <p className="adm-cnt-preview-text" dir="auto">
          {fillTemplate(body, TEMPLATE_PREVIEW_VALUES)}
        </p>
      </section>
      {error ? (
        <p className="adm-cnt-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="adm-cnt-btns">
        <button type="submit" className="btn btn-primary" disabled={!dirty || pending || unknown.length > 0} aria-busy={pending || undefined}>
          {pending ? "جارٍ الحفظ…" : "احفظ القالب"}
        </button>
        {dirty ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setName(item.name);
              setBody(item.body);
              setError(null);
            }}
            disabled={pending}
          >
            ارجع للمحفوظ
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** قوالب رسائل واتساب التي يرسلها المشرف من صفحة الطلب برقم العميل: تعديل بمعاينة، ورفض المتغيرات المجهولة */
export function TemplatesManager({ initial }: { initial: readonly TemplateItem[] }) {
  const [items, setItems] = useState<TemplateItem[]>([...initial]);
  const [selected, setSelected] = useState<string | null>(initial[0]?.key ?? null);
  if (items.length === 0) {
    return (
      <EmptyState icon="messageCircle" title="ما فيه قوالب رسائل">
        القوالب تنزل مع بيانات النظام الأولى. إذا ما ظهرت، تواصل مع القائد.
      </EmptyState>
    );
  }
  const current = items.find((i) => i.key === selected) ?? items[0];
  return (
    <div className="adm-cnt-split">
      <ul className="adm-cnt-pick" aria-label="القوالب">
        {items.map((i) => (
          <li key={i.key}>
            <button type="button" className="adm-cnt-pick-btn" aria-pressed={i.key === current.key} onClick={() => setSelected(i.key)}>
              <b>{i.name}</b>
              <Chip tone="outline">{i.key}</Chip>
            </button>
          </li>
        ))}
      </ul>
      <section className="adm-cnt-card" aria-label={current.name}>
        <TemplateEditor key={current.key} item={current} onSaved={(next) => setItems((prev) => prev.map((i) => (i.key === next.key ? next : i)))} />
      </section>
    </div>
  );
}
