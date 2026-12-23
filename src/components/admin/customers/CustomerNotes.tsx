"use client";

import { useState, useTransition } from "react";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { formatDayTime } from "@/components/admin/kit/time";
import { addCustomerNote } from "@/lib/actions/admin/customers";
import { MAX_NOTE_LENGTH } from "@/lib/validation/admin/customers";

export interface NoteView {
  id: string;
  body: string;
  author_name: string | null;
  created_at: string;
}

/** الملاحظات الداخلية (customer_notes): لا يراها العميل. الجديدة تظهر فوراً باسم كاتبها وتُسجَّل في سجل النشاط */
export function CustomerNotes({ customerId, initial }: { customerId: string; initial: readonly NoteView[] }) {
  const toast = useToast();
  const [notes, setNotes] = useState<readonly NoteView[]>(initial);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    start(async () => {
      const res = await addCustomerNote({ customer_id: customerId, body });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNotes((prev) => [res.note, ...prev]);
      setBody("");
      toast.show({ message: "انحفظت الملاحظة", tone: "success" });
    });
  }

  return (
    <div className="adm-ppl-notes">
      <form onSubmit={submit} className="adm-ppl-note-form">
        <Field label="ملاحظة داخلية" hint="ما يراها العميل، وتظهر لكل من يفتح ملفه" error={error}>
          {(p) => (
            <textarea
              {...p}
              className="textarea"
              rows={3}
              maxLength={MAX_NOTE_LENGTH}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="مثلاً: يفضّل الاتصال بعد العصر"
            />
          )}
        </Field>
        <button type="submit" className="btn btn-secondary" disabled={pending || body.trim().length < 2} aria-busy={pending || undefined}>
          {pending ? "جارٍ الحفظ…" : "احفظ الملاحظة"}
        </button>
      </form>
      {notes.length === 0 ? (
        <p className="adm-ppl-empty">ما فيه ملاحظات على هذا العميل.</p>
      ) : (
        <ul className="adm-ppl-list" aria-label="الملاحظات الداخلية">
          {notes.map((n) => (
            <li key={n.id} className="adm-ppl-row is-note">
              <p className="adm-ppl-note-body">{n.body}</p>
              <p className="adm-ppl-sub">
                {n.author_name ?? "موظف"} · <time dateTime={n.created_at}>{formatDayTime(n.created_at)}</time>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
