"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { arrivalCheckAction, cancelOrderAction, resumeOrderAction, updateAddressAction } from "@/lib/actions/orders";
import { uploadMedia } from "@/lib/media";
import { AFTER_MESSAGES } from "@/lib/validation/after";
import { canCancelOrder, canCheckArrival, canFixAddress, canResumeOrder, hasDocumentKind, returnAvailability, type OrderView } from "./model";

type Panel = "cancel" | "resume" | "address" | "arrival" | null;

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p className="form-error" role="alert">
      {text}
    </p>
  ) : null;
}

/** «أكمل بياناتك»: رقم الهيكل أو صورة الاستمارة، أو العنوان. العدّاد يستأنف بعد الإكمال */
function ResumeForm({ order, done }: { order: OrderView; done: () => void }) {
  const id = useId();
  const [vin, setVin] = useState("");
  const [addressId, setAddressId] = useState<string | null>(order.addresses[0]?.id ?? null);
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = order.awaiting_fields ?? [];
  const needVin = missing.includes("vin");
  const needAddress = missing.includes("address");

  async function pickImage(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const res = await uploadMedia(file, { kind: "istimara", alt: "صورة استمارة السيارة" });
    setBusy(false);
    if (res.ok) setMediaId(res.id);
    else setError(res.error);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await resumeOrderAction({
      request: order.id,
      ...(vin.trim() ? { vin } : {}),
      ...(mediaId ? { istimara_media_id: mediaId } : {}),
      ...(needAddress && addressId ? { address_id: addressId } : {}),
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    done();
  }

  return (
    <form className="order-panel" onSubmit={submit} noValidate>
      {needVin && (
        <>
          <label className="label" htmlFor={`${id}-vin`}>
            رقم الهيكل (17 خانة)
          </label>
          <input id={`${id}-vin`} className="input t-data" dir="ltr" autoComplete="off" autoCapitalize="characters" maxLength={20} value={vin} onChange={(e) => setVin(e.target.value)} placeholder="JTMHV05J604123456" />
          <p className="hint">تلقاه في الاستمارة أو عند أسفل الزجاج الأمامي. أو ارفع صورة الاستمارة بدله.</p>
          <label className="label" htmlFor={`${id}-img`}>
            صورة الاستمارة
          </label>
          <input id={`${id}-img`} className="input" type="file" accept="image/*" onChange={(e) => void pickImage(e.target.files?.[0])} />
          {mediaId && <p className="hint">وصلتنا الصورة.</p>}
        </>
      )}
      {needAddress &&
        (order.addresses.length > 0 ? (
          <Choice
            legend="عنوان التوصيل"
            variant="cards"
            value={addressId}
            onChange={setAddressId}
            options={order.addresses.map((a) => ({ value: a.id, label: a.recipient_name, hint: [a.district, a.short_address].filter(Boolean).join("، ") }))}
          />
        ) : (
          <p className="hint">ما عندك عنوان محفوظ في {order.city_name ?? "مدينة الطلب"}. كلمنا على واتساب ونضيفه معك.</p>
        ))}
      <ErrorLine text={error} />
      <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
        {busy ? "جارٍ الإرسال…" : "أكمل الطلب"}
      </button>
    </form>
  );
}

/** «صحّح العنوان»: مباشر قبل البوليصة داخل المدينة نفسها، وغيره طلب يراجعه المشرف */
function AddressForm({ order, done }: { order: OrderView; done: (message: string) => void }) {
  const [addressId, setAddressId] = useState<string | null>(order.address?.id ?? order.addresses[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!addressId) return setError(AFTER_MESSAGES.address);
    setBusy(true);
    setError(null);
    const res = await updateAddressAction({ request: order.id, address_id: addressId });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    done(res.status === "updated" ? "حدّثنا العنوان في طلبك." : "وصل طلب تعديل العنوان، والمشرف يراجعه ويرد عليك.");
  }

  if (order.addresses.length === 0) return <p className="order-panel hint">ما عندك عناوين محفوظة في {order.city_name ?? "مدينة الطلب"}. كلمنا على واتساب ونعدّله معك.</p>;
  return (
    <form className="order-panel" onSubmit={submit} noValidate>
      <Choice
        legend="العنوان الصحيح"
        variant="cards"
        value={addressId}
        onChange={setAddressId}
        options={order.addresses.map((a) => ({ value: a.id, label: a.recipient_name, hint: [a.district, a.short_address].filter(Boolean).join("، ") }))}
      />
      <p className="hint">قبل خروج الشحنة نعدّله مباشرة. بعدها نرفعه للمشرف يراجعه مع شركة الشحن.</p>
      <ErrorLine text={error} />
      <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
        {busy ? "جارٍ الحفظ…" : "حدّث العنوان"}
      </button>
    </form>
  );
}

/** «وصلت سليمة؟»: عدد الكراتين اللي وصلتك، والناقص أو التالف يفتح «تحتاج تدخل» ولا يُغلق الطلب */
function ArrivalForm({ order, done }: { order: OrderView; done: (message: string) => void }) {
  const id = useId();
  const expected = order.shipments.reduce((n, s) => n + s.cartons, 0);
  const [count, setCount] = useState(expected > 0 ? String(expected) : "");
  const [ok, setOk] = useState<"ok" | "damaged">("ok");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await arrivalCheckAction({ request: order.id, cartons_received: count === "" ? Number.NaN : Number(count), ok: ok === "ok", note: note || undefined });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    done(res.flagged ? "سجّلنا ملاحظتك، والمشرف يتواصل معك لين نحلها." : "الله يعطيك العافية، سجّلنا وصول طلبك سليماً.");
  }

  return (
    <form className="order-panel" onSubmit={submit} noValidate>
      <label className="label" htmlFor={`${id}-n`}>
        كم كرتون وصلك؟{expected > 0 ? ` (المرسل ${expected})` : ""}
      </label>
      <input id={`${id}-n`} className="input t-data" inputMode="numeric" dir="ltr" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} maxLength={3} />
      <Choice legend="حالة الكراتين" variant="split" value={ok} onChange={setOk} options={[{ value: "ok", label: "وصلت سليمة" }, { value: "damaged", label: "فيها تلف" }]} />
      <label className="label" htmlFor={`${id}-note`}>
        ملاحظة (اختياري)
      </label>
      <textarea id={`${id}-note`} className="textarea" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <ErrorLine text={error} />
      <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
        {busy ? "جارٍ الإرسال…" : "سجّل الوصول"}
      </button>
    </form>
  );
}

/**
 * أزرار الطلب بحسب المرحلة (برومت v3.0 §4.1): ألغِ الطلب قبل الدفع، أكمل بياناتك عند «بانتظار بيانات منك»،
 * صحّح العنوان، وصلت سليمة؟ بعدد الكراتين، قيّم طلبك، طلب إرجاع أو بلاغ تلف، الفاتورة، ووثيقة الصيانة.
 */
export function OrderActions({ order }: { order: OrderView }) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const avail = returnAvailability(order);
  const showArrival = canCheckArrival(order, order.arrival !== null);

  function toggle(next: Exclude<Panel, null>) {
    setMessage(null);
    setError(null);
    setPanel((p) => (p === next ? null : next));
  }
  function finish(text: string) {
    setPanel(null);
    setMessage(text);
    router.refresh();
  }

  function cancel() {
    start(async () => {
      setError(null);
      const res = await cancelOrderAction({ request: order.id, reason: reason || undefined });
      if (!res.ok) return setError(res.error);
      finish("ألغينا طلبك.");
    });
  }

  const buttons: { key: string; node: React.ReactNode }[] = [];
  if (canResumeOrder(order)) {
    buttons.push({
      key: "resume",
      node: (
        <button type="button" className="btn btn-primary btn-lg" aria-expanded={panel === "resume"} onClick={() => toggle("resume")}>
          <Icon name="clipboardList" size={18} />
          أكمل بياناتك
        </button>
      ),
    });
  }
  if (canFixAddress(order)) {
    buttons.push({
      key: "address",
      node: (
        <button type="button" className="btn btn-secondary" aria-expanded={panel === "address"} onClick={() => toggle("address")}>
          <Icon name="mapPin" size={18} />
          صحّح العنوان
        </button>
      ),
    });
  }
  if (showArrival) {
    buttons.push({
      key: "arrival",
      node: (
        <button type="button" className="btn btn-primary" aria-expanded={panel === "arrival"} onClick={() => toggle("arrival")}>
          <Icon name="package" size={18} />
          وصلت سليمة؟
        </button>
      ),
    });
  }
  if (order.stage === "delivered" && order.review && !order.review.used) {
    buttons.push({
      key: "review",
      node: (
        <Link href={`/review/${order.review.token}`} className="btn btn-primary">
          <Icon name="badgeCheck" size={18} />
          قيّم طلبك
        </Link>
      ),
    });
  }
  if (order.stage === "delivered" && avail.any && (avail.withdrawal || avail.quick_damage || order.lines.length > 0)) {
    buttons.push({
      key: "return",
      node: (
        <Link href={`/orders/${order.id}/return`} className="btn btn-secondary">
          <Icon name="rotateCcw" size={18} />
          {avail.withdrawal ? "طلب إرجاع أو بلاغ تلف" : "بلاغ تلف أو ضمان"}
        </Link>
      ),
    });
  }
  if (order.invoice) {
    buttons.push({
      key: "invoice",
      node: (
        <Link href={`/invoice/${order.invoice.token}`} className="btn btn-secondary">
          <Icon name="receipt" size={18} />
          الفاتورة
        </Link>
      ),
    });
  }
  if (order.document && hasDocumentKind(order)) {
    buttons.push({
      key: "document",
      node: (
        <Link href={`/orders/${order.id}/document`} className="btn btn-secondary">
          <Icon name="scrollText" size={18} />
          وثيقة الصيانة
        </Link>
      ),
    });
  }
  if (canCancelOrder(order)) {
    buttons.push({
      key: "cancel",
      node: (
        <button type="button" className="btn btn-ghost order-cancel" aria-expanded={panel === "cancel"} onClick={() => toggle("cancel")}>
          <Icon name="x" size={18} />
          ألغِ الطلب
        </button>
      ),
    });
  }

  if (buttons.length === 0 && !message) return null;
  return (
    <section className="card order-actions" aria-labelledby="order-actions-title">
      <h2 id="order-actions-title" className="req-details-title">
        وش تقدر تسوي
      </h2>
      {message && (
        <p className="order-done" role="status">
          <Icon name="check" size={16} /> {message}
        </p>
      )}
      <div className="order-actions-row">
        {buttons.map((b) => (
          <span key={b.key} className="order-actions-item">
            {b.node}
          </span>
        ))}
      </div>
      {panel === "resume" && <ResumeForm order={order} done={() => finish("وصلتنا بياناتك، والعدّاد كمّل.")} />}
      {panel === "address" && <AddressForm order={order} done={finish} />}
      {panel === "arrival" && <ArrivalForm order={order} done={finish} />}
      {panel === "cancel" && (
        <div className="order-panel">
          <p>تبي تلغي الطلب؟ ما تقدر ترجعه بعد الإلغاء، وتقدر تسوي طلب جديد وقت ما تبي.</p>
          <label className="label" htmlFor="order-cancel-reason">
            السبب (اختياري)
          </label>
          <input id="order-cancel-reason" className="input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
          <ErrorLine text={error} />
          <div className="order-actions-row">
            <button type="button" className="btn btn-primary" disabled={pending} onClick={cancel}>
              {pending ? "جارٍ الإلغاء…" : "نعم، ألغِ الطلب"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPanel(null)}>
              لا، خلّه
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
