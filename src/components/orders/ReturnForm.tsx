"use client";

import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { submitReturnAction } from "@/lib/actions/orders";
import { formatClock, formatShortDate } from "@/lib/format";
import { uploadMedia } from "@/lib/media";
import { AFTER_MESSAGES } from "@/lib/validation/after";
import { RETURN_TYPE_LABEL, returnAvailability, type OrderReturnView, type OrderView } from "./model";

type ReturnType = OrderReturnView["type"];

const TYPE_HINT: Record<ReturnType, string> = {
  withdrawal: "ترجع القطعة خلال مدة الإرجاع من التسليم، والسبب اختياري.",
  our_error: "وصلتك قطعة غير اللي طلبتها، أو ناقصة من طلبك.",
  transit_damage: "بلاغ سريع عن تلف الشحن خلال 48 ساعة من التسليم، والصورة مطلوبة.",
  warranty: "عيب في القطعة ضمن مدة الضمان.",
};

function receiptTime(at: string): string {
  const d = new Date(at);
  const { time, period } = formatClock(d);
  return `${formatShortDate(d)}، ${time} ${period}`;
}

/**
 * نموذج الإرجاع وبلاغ التلف والضمان (برومت v3.0 §4.1 و§4.5): العدول خلال مدة الإرجاع (7 أيام من التسليم)
 * والسبب فيه اختياري، وبلاغ التلف السريع خلال 48 ساعة بصورة، وبعدها نفس النموذج للعدول أو الضمان. الطلب
 * يصدر إيصالاً برقمه ووقته. الصور تُرفع بـuploadMedia فيُحذف منها EXIF.
 */
export function ReturnForm({ order }: { order: OrderView }) {
  const id = useId();
  const avail = useMemo(() => returnAvailability(order), [order]);
  const types = useMemo(() => {
    const list: ReturnType[] = [];
    if (avail.withdrawal) list.push("withdrawal");
    if (order.fulfillment === "ship" && avail.quick_damage) list.push("transit_damage");
    list.push("warranty", "our_error");
    return list;
  }, [avail, order.fulfillment]);
  const [type, setType] = useState<ReturnType>(types[0]);
  const lines = order.lines.filter((l) => l.status === "active" && l.item_type !== "tow");
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ number: string; at: string } | null>(null);

  function toggle(lineId: string, quantity: number) {
    setChosen((c) => {
      const next = { ...c };
      if (next[lineId]) delete next[lineId];
      else next[lineId] = quantity;
      return next;
    });
  }

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    if (photos.length >= 6) return setError(AFTER_MESSAGES.photos);
    setBusy(true);
    setError(null);
    const res = await uploadMedia(file, { kind: type === "transit_damage" ? "damage" : "return", alt: type === "transit_damage" ? "صورة تلف الشحنة" : "صورة القطعة المرتجعة" });
    setBusy(false);
    if (res.ok) setPhotos((p) => [...p, res.id]);
    else setError(res.error);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const items = Object.entries(chosen).map(([request_item_id, quantity]) => ({ request_item_id, quantity }));
    if (items.length === 0) return setError(AFTER_MESSAGES.items);
    setBusy(true);
    setError(null);
    const res = await submitReturnAction({ request: order.id, type, reason: reason || undefined, items, photos });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setReceipt({ number: res.receipt_number, at: res.created_at });
  }

  if (receipt) {
    return (
      <section className="card sent return-receipt" aria-labelledby="return-done">
        <span className="tile-ic sent-ic">
          <Icon name="receipt" size={26} strokeWidth={2} />
        </span>
        <h1 id="return-done" className="sent-title" tabIndex={-1}>
          وصل طلبك
        </h1>
        <p className="sent-say">المشرف يراجعه ويتواصل معك على واتساب. هذا إيصال طلبك.</p>
        <dl className="sent-meta">
          <div>
            <dt>رقم الإيصال</dt>
            <dd className="t-data" translate="no" data-testid="return-receipt">
              {receipt.number}
            </dd>
          </div>
          <div>
            <dt>الوقت</dt>
            <dd>{receiptTime(receipt.at)}</dd>
          </div>
          <div>
            <dt>النوع</dt>
            <dd>{RETURN_TYPE_LABEL[type]}</dd>
          </div>
        </dl>
        <div className="sent-actions">
          <Link href={`/orders/${order.id}`} className="btn btn-primary btn-lg">
            ارجع للطلب
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form className="card review-form" onSubmit={submit} noValidate aria-labelledby="return-title">
      <h1 id="return-title" className="req-details-title">
        إرجاع أو بلاغ تلف
      </h1>
      <p className="review-for">
        الطلب <span className="t-data" translate="no">{order.code}</span>
        {avail.withdrawal && avail.closes_at ? "، مدة الإرجاع شغالة" : ""}
      </p>
      <Choice<ReturnType> legend="وش تبي؟" variant="cards" name={`${id}-type`} value={type} onChange={setType} options={types.map((t) => ({ value: t, label: RETURN_TYPE_LABEL[t], hint: TYPE_HINT[t] }))} />
      <fieldset className="choice-set">
        <legend className="label">اختر القطعة</legend>
        <div className="return-lines">
          {lines.map((line) => (
            <label key={line.id} className="check-row">
              <input type="checkbox" checked={!!chosen[line.id]} onChange={() => toggle(line.id, line.quantity)} />
              <span>
                {line.label}
                {line.quantity > 1 ? ` (الكمية ${line.quantity})` : ""}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="label" htmlFor={`${id}-reason`}>
        {type === "withdrawal" ? "السبب (اختياري)" : "وش المشكلة؟"}
      </label>
      <textarea id={`${id}-reason`} className="textarea" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      <label className="label" htmlFor={`${id}-photo`}>
        {type === "transit_damage" ? "صورة التلف (مطلوبة)" : "صور (اختياري)"}
      </label>
      <input id={`${id}-photo`} className="input" type="file" accept="image/*" onChange={(e) => void addPhoto(e.target.files?.[0])} />
      {photos.length > 0 && <p className="hint">وصلتنا {photos.length} صورة.</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
        {busy ? "جارٍ الإرسال…" : "أرسل الطلب"}
      </button>
    </form>
  );
}
