"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { submitReviewAction } from "@/lib/actions/orders";
import { uploadMedia } from "@/lib/media";
import { AFTER_MESSAGES } from "@/lib/validation/after";

type Rate = "1" | "2" | "3" | "4" | "5";
const RATES: { value: Rate; label: string }[] = [
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "5", label: "5" },
];

function Rating({ legend, value, onChange, name }: { legend: string; value: Rate | null; onChange: (v: Rate) => void; name: string }) {
  return (
    <div className="rate-set">
      <Choice<Rate> legend={legend} name={name} variant="seg" value={value} onChange={onChange} options={RATES} />
      <p className="rate-ends" aria-hidden="true">
        <span>1 ضعيف</span>
        <span>5 ممتاز</span>
      </p>
    </div>
  );
}

/**
 * التقييم لمرة واحدة بالرمز (برومت v3.0 §4.5): الأبعاد الثلاثة (القطعة، والتغليف، والتوصيل)، والسؤال
 * «القطعة طابقت سيارتك؟» لطلب القطع، وتعليق وصورة اختيارية. التغليف والتوصيل يُسألان لطلب التوصيل فقط.
 * الصورة لمن عنده جلسة (الرفع يحتاج دخولاً)، ويُحذف منها EXIF في الخادم.
 */
export function ReviewForm({
  token,
  code,
  items,
  kind,
  delivery,
  canUpload,
}: {
  token: string;
  code: string;
  items: string[];
  kind: string;
  delivery: boolean;
  canUpload: boolean;
}) {
  const id = useId();
  const [part, setPart] = useState<Rate | null>(null);
  const [packing, setPacking] = useState<Rate | null>(null);
  const [shipping, setShipping] = useState<Rate | null>(null);
  const [matched, setMatched] = useState<"yes" | "no" | null>(null);
  const [comment, setComment] = useState("");
  const [showName, setShowName] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const res = await uploadMedia(file, { kind: "review", alt: "صورة من العميل مع التقييم" });
    setBusy(false);
    if (res.ok) setPhoto(res.id);
    else setError(res.error);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!part) return setError(AFTER_MESSAGES.rating);
    setBusy(true);
    setError(null);
    const res = await submitReviewAction({
      token,
      part_rating: Number(part),
      packing_rating: delivery && packing ? Number(packing) : null,
      delivery_rating: delivery && shipping ? Number(shipping) : null,
      matched: kind === "part" && matched ? matched === "yes" : null,
      comment,
      photo_media_id: photo,
      show_name: showName,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDone(true);
  }

  if (done) {
    return (
      <section className="card sent" aria-labelledby="review-done">
        <span className="tile-ic sent-ic">
          <Icon name="check" size={26} strokeWidth={2} />
        </span>
        <h1 id="review-done" className="sent-title" tabIndex={-1}>
          وصل تقييمك
        </h1>
        <p className="sent-say">يعطيك العافية، رأيك يوصل للفريق ويساعدنا نتحسن.</p>
        <div className="sent-actions">
          <Link href="/orders" className="btn btn-primary btn-lg">
            طلباتي
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form className="card review-form" onSubmit={submit} noValidate aria-labelledby="review-title">
      <h1 id="review-title" className="req-details-title">
        قيّم طلبك
      </h1>
      <p className="review-for">
        الطلب <span className="t-data" translate="no">{code}</span>
        {items.length > 0 ? `: ${items.join("، ")}` : ""}
      </p>
      <Rating legend="القطعة أو الخدمة" name={`${id}-part`} value={part} onChange={setPart} />
      {delivery && (
        <>
          <Rating legend="التغليف" name={`${id}-packing`} value={packing} onChange={setPacking} />
          <Rating legend="التوصيل" name={`${id}-delivery`} value={shipping} onChange={setShipping} />
        </>
      )}
      {kind === "part" && (
        <Choice<"yes" | "no"> legend="القطعة طابقت سيارتك؟" name={`${id}-matched`} variant="split" value={matched} onChange={setMatched} options={[{ value: "yes", label: "إي، طابقت" }, { value: "no", label: "لا، ما طابقت" }]} />
      )}
      <label className="label" htmlFor={`${id}-comment`}>
        تعليقك (اختياري)
      </label>
      <textarea id={`${id}-comment`} className="textarea" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      {canUpload && (
        <>
          <label className="label" htmlFor={`${id}-photo`}>
            صورة (اختياري)
          </label>
          <input id={`${id}-photo`} className="input" type="file" accept="image/*" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
          {photo && <p className="hint">وصلتنا الصورة.</p>}
        </>
      )}
      <label className="check-row">
        <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
        <span>اعرض اسمي الأول مع تقييمي</span>
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
        {busy ? "جارٍ الإرسال…" : "أرسل التقييم"}
      </button>
    </form>
  );
}
