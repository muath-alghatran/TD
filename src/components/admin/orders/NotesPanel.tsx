"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { Field } from "@/components/admin/kit/Field";
import { formatDayTime } from "@/components/admin/kit/time";
import { useToast } from "@/components/admin/kit/Toast";
import { addNoteAction } from "@/lib/actions/admin/orders";

/** ملاحظات داخلية على الطلب لا يراها العميل */
export function NotesPanel({
  requestId,
  notes,
}: {
  requestId: string;
  notes: { id: string; body: string; author: string | null; at: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim() === "" || busy) return;
    setBusy(true);
    setError(null);
    const result = await addNoteAction({ request_id: requestId, body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setBody("");
    toast.show({ message: "أُضيفت الملاحظة", tone: "success" });
    router.refresh();
  }

  return (
    <DetailSection title="ملاحظات داخلية" id="notes">
      <form className="adm-ord-note-form" onSubmit={(e) => void add(e)}>
        <Field label="ملاحظة جديدة" hint="ما يراها العميل" error={error}>
          {(p) => (
            <textarea
              {...p}
              className="textarea"
              rows={2}
              maxLength={1000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          )}
        </Field>
        <button
          type="submit"
          className="btn btn-secondary"
          disabled={body.trim() === "" || busy}
          aria-busy={busy || undefined}
        >
          أضف الملاحظة
        </button>
      </form>
      {notes.length > 0 ? (
        <ul className="adm-ord-notes">
          {notes.map((n) => (
            <li key={n.id}>
              <p>{n.body}</p>
              <p className="muted">
                {n.author ?? "موظف"} · {formatDayTime(n.at)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">ما فيه ملاحظات بعد.</p>
      )}
    </DetailSection>
  );
}
