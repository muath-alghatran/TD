"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { uploadMedia } from "@/lib/media";

type State = { kind: "idle" } | { kind: "busy" } | { kind: "done"; name: string } | { kind: "error"; message: string };

/**
 * صورة الاستمارة بديلاً لرقم الهيكل (الملحق ب 5.2): تُجهَّز في المتصفح (إعادة رسم تسقط بيانات الموقع
 * المخفية) وتُرفع إلى حاوية خاصة، ويرجع معرّفها للطلب. التنبيه ظاهر: غطِّ بقية الاستمارة أو قصّها.
 */
export function IstimaraUpload({ mediaId, onChange }: { mediaId: string | null; onChange: (id: string | null) => void }) {
  const id = useId();
  const [state, setState] = useState<State>({ kind: "idle" });

  async function pick(file: File | undefined) {
    if (!file) return;
    setState({ kind: "busy" });
    const res = await uploadMedia(file, { kind: "istimara", alt: "صورة استمارة السيارة لرقم الهيكل" });
    if (res.ok) {
      onChange(res.id);
      setState({ kind: "done", name: file.name });
    } else {
      onChange(null);
      setState({ kind: "error", message: res.error });
    }
  }

  return (
    <div className="co-istimara">
      <p className="hint">
        <Icon name="info" size={13} className="inline" /> ارفع صورة الاستمارة وقد غطّيت أو قصّيت كل بياناتها ما عدا سطر رقم الهيكل. نستعملها لقراءة الرقم فقط.
      </p>
      <label htmlFor={id} className="btn btn-secondary btn-block co-upload">
        <Icon name="camera" size={18} />
        {state.kind === "busy" ? "جارٍ الرفع…" : mediaId ? "غيّر الصورة" : "ارفع صورة الاستمارة"}
      </label>
      <input id={id} type="file" accept="image/*" className="sr-only" disabled={state.kind === "busy"} onChange={(e) => void pick(e.target.files?.[0])} />
      <p className="hint" role="status" aria-live="polite">
        {state.kind === "done" && mediaId ? `وصلتنا الصورة (${state.name}).` : ""}
        {state.kind === "error" ? state.message : ""}
      </p>
      {mediaId && (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            onChange(null);
            setState({ kind: "idle" });
          }}
        >
          احذف الصورة
        </button>
      )}
    </div>
  );
}
