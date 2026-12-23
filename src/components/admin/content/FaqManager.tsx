"use client";

import { useState, useTransition } from "react";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { Chip } from "@/components/admin/kit/Chip";
import { useConfirm } from "@/components/admin/kit/ConfirmDialog";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import {
  createFaqAction,
  deleteFaqAction,
  reorderFaqAction,
  saveFaqAction,
  undoDeleteFaqAction,
} from "@/lib/actions/admin/content";
import { FAQ_SCOPES, FAQ_SCOPE_LABELS, MAX_FAQ_A, MAX_FAQ_Q, type FaqScopeKey } from "@/lib/validation/admin/content";
import { clip } from "./content-format";

export interface FaqItem {
  id: string;
  scopes: string[];
  q: string;
  a: string;
  sort: number;
}

function scopeLabel(scope: string): string {
  return FAQ_SCOPE_LABELS[scope as FaqScopeKey] ?? scope;
}

function FaqForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: { q: string; a: string; scopes: string[] };
  submitLabel: string;
  onSubmit: (value: { q: string; a: string; scopes: string[] }) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [q, setQ] = useState(initial.q);
  const [a, setA] = useState(initial.a);
  const [scopes, setScopes] = useState<string[]>(initial.scopes);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle(scope: string) {
    setScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    start(async () => {
      const message = await onSubmit({ q, a, scopes });
      if (message) setError(message);
    });
  }

  return (
    <form className="adm-cnt-form" onSubmit={submit} noValidate>
      <Field label="السؤال" required>
        {(p) => <input {...p} className="input" value={q} maxLength={MAX_FAQ_Q} onChange={(e) => setQ(e.target.value)} />}
      </Field>
      <Field label="الجواب" required hint="اكتبه بلهجتنا الخفيفة، ولا تعد بشي ما حدده المركز">
        {(p) => <textarea {...p} className="textarea" rows={5} value={a} maxLength={MAX_FAQ_A} onChange={(e) => setA(e.target.value)} />}
      </Field>
      <fieldset className="adm-cnt-scopes">
        <legend>وين يظهر السؤال؟</legend>
        {FAQ_SCOPES.map((scope) => (
          <label key={scope} className="adm-cnt-check">
            <input type="checkbox" checked={scopes.includes(scope)} onChange={() => toggle(scope)} />
            <span>{FAQ_SCOPE_LABELS[scope]}</span>
          </label>
        ))}
      </fieldset>
      {error ? (
        <p className="adm-cnt-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="adm-cnt-btns">
        <button type="submit" className="btn btn-primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? "جارٍ الحفظ…" : submitLabel}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={pending}>
          إلغاء
        </button>
      </div>
    </form>
  );
}

/** الأسئلة الشائعة: إضافة وتعديل وحذف بتراجع وترتيب. كل حفظ يحدّث الموقع خلال ثوانٍ */
export function FaqManager({ initial }: { initial: readonly FaqItem[] }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [items, setItems] = useState<FaqItem[]>([...initial]);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [busy, setBusy] = useState(false);

  async function create(v: { q: string; a: string; scopes: string[] }): Promise<string | null> {
    const res = await createFaqAction(v);
    if (!res.ok) return res.error;
    setItems((prev) => [...prev, res.faq]);
    setEditing(null);
    toast.show({ message: "انضاف السؤال وظهر في الموقع", tone: "success" });
    return null;
  }

  async function save(id: string, v: { q: string; a: string; scopes: string[] }): Promise<string | null> {
    const res = await saveFaqAction({ id, ...v });
    if (!res.ok) return res.error;
    setItems((prev) => prev.map((i) => (i.id === id ? res.faq : i)));
    setEditing(null);
    toast.show({ message: "انحفظ التعديل وتحدّث الموقع", tone: "success" });
    return null;
  }

  async function remove(item: FaqItem) {
    const ok = await confirm({
      title: "نحذف هذا السؤال؟",
      details: [`«${clip(item.q, 80)}» يختفي من الموقع خلال ثوانٍ.`, "تقدر ترجعه بزر التراجع بعد الحذف، أو من «سجل التعديلات»."],
      confirmLabel: "احذف السؤال",
      tone: "danger",
      acknowledge: "فهمت إن السؤال يختفي من الموقع",
    });
    if (!ok) return;
    const res = await deleteFaqAction({ id: item.id });
    if (!res.ok) {
      toast.show({ message: res.error, tone: "error" });
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    toast.show({
      message: "انحذف السؤال",
      undo: {
        label: "تراجع",
        onUndo: async () => {
          const back = await undoDeleteFaqAction(item);
          if (!back.ok) {
            toast.show({ message: back.error, tone: "error" });
            return;
          }
          setItems((prev) => [...prev.filter((i) => i.id !== item.id), back.faq].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id)));
        },
      },
    });
  }

  async function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= items.length || busy) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    setBusy(true);
    const res = await reorderFaqAction({ ids: next.map((i) => i.id) });
    setBusy(false);
    if (!res.ok) {
      setItems(items);
      toast.show({ message: res.error, tone: "error" });
    }
  }

  return (
    <div className="adm-cnt-stack">
      {dialog}
      <div className="adm-cnt-toolbar">
        <p className="adm-cnt-note">
          {items.length} سؤال. الترتيب هنا هو ترتيبها في الموقع، وأهم ثلاثة في «الرئيسية وعن TD» تظهر في الصفحة الأولى.
        </p>
        {editing !== "new" ? (
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            أضف سؤالاً
          </button>
        ) : null}
      </div>
      {editing === "new" ? (
        <section className="adm-cnt-card" aria-label="سؤال جديد">
          <h3 className="adm-cnt-h3">سؤال جديد</h3>
          <FaqForm initial={{ q: "", a: "", scopes: ["support"] }} submitLabel="أضف السؤال" onSubmit={create} onCancel={() => setEditing(null)} />
        </section>
      ) : null}
      {items.length === 0 ? (
        <EmptyState icon="fileText" title="ما فيه أسئلة شائعة بعد" actions={<button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>أضف أول سؤال</button>}>
          الأسئلة اللي تكتبها تظهر في صفحة الدعم والرئيسية ومتجر المفاتيح وعروض التصفية حسب المكان اللي تختاره.
        </EmptyState>
      ) : (
        <ol className="adm-cnt-list" aria-label="الأسئلة الشائعة">
          {items.map((item, index) => (
            <li key={item.id} className="adm-cnt-item">
              {editing === item.id ? (
                <FaqForm initial={item} submitLabel="احفظ التعديل" onSubmit={(v) => save(item.id, v)} onCancel={() => setEditing(null)} />
              ) : (
                <>
                  <div className="adm-cnt-item-body">
                    <p className="adm-cnt-q">{item.q}</p>
                    <p className="adm-cnt-a">{clip(item.a, 220)}</p>
                    <p className="adm-cnt-chips">
                      {item.scopes.map((s) => (
                        <Chip key={s} tone="outline">
                          {scopeLabel(s)}
                        </Chip>
                      ))}
                    </p>
                  </div>
                  <div className="adm-cnt-actions">
                    <button type="button" className="adm-cnt-icon" onClick={() => move(index, -1)} disabled={index === 0 || busy} aria-label={`حرّك «${clip(item.q, 40)}» لفوق`}>
                      <AdminIcon name="chevronUp" />
                    </button>
                    <button type="button" className="adm-cnt-icon" onClick={() => move(index, 1)} disabled={index === items.length - 1 || busy} aria-label={`حرّك «${clip(item.q, 40)}» لتحت`}>
                      <AdminIcon name="chevronDown" />
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => setEditing(item.id)}>
                      عدّل
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => remove(item)}>
                      احذف
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
