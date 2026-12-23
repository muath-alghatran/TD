"use client";

import { useId, useState } from "react";
import { uploadMedia } from "@/lib/media";

/**
 * خانة صورة واحدة من الصور الثلاث للكرتون: تفتح الكاميرا الخلفية على الآيباد والجوال، وتجهّز الصورة في
 * المتصفح (إسقاط EXIF وضغط) ثم ترفعها إلى الحاوية الخاصة، وتعيد معرّف media. المعاينة محلية من الملف
 * نفسه. تُستبدل بصورة جديدة بنفس الخانة.
 */
export function PhotoSlot({
  label,
  hint,
  alt,
  mediaId,
  onChange,
}: {
  label: string;
  hint: string;
  alt: string;
  mediaId: string | null;
  onChange: (id: string | null) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const res = await uploadMedia(file, { kind: "package", alt });
    setBusy(false);
    if (res.ok) {
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(file));
      onChange(res.id);
    } else {
      setError(res.error);
    }
  }

  return (
    <div className={`adm-sh-photo${mediaId ? " is-done" : ""}`}>
      <label htmlFor={id} className="label">{label}</label>
      <p className="hint">{hint}</p>
      {preview ? (
        // معاينة محلية من ملف المستخدم (blob)، لا صورة محسّنة من الخادم
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt={alt} className="adm-sh-photo-img" width={160} height={120} />
      ) : null}
      <input
        id={id}
        className="adm-sh-photo-input"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void pick(e.target.files?.[0])}
        disabled={busy}
        aria-describedby={error ? `${id}-err` : undefined}
      />
      <span className="adm-cell-sub" role="status">
        {busy ? "جارٍ رفع الصورة…" : mediaId ? "تم رفع الصورة" : "ما انرفعت صورة بعد"}
      </span>
      {error ? <p id={`${id}-err`} className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
