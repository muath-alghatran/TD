"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { createShipmentAction } from "@/lib/actions/admin/shipping";
import type { NewShipmentContext } from "@/lib/db/admin/shipping";
import { packageChargeableKg, packageLane } from "@/lib/domain/shipping";
import { declaredValueIssue, parseCm, parseGrams, parseHalalas } from "@/lib/validation/admin/shipping";
import { Chip } from "../kit/Chip";
import { Field, FormRow } from "../kit/Field";
import { useAdminHref } from "../shell/AdminHref";
import { ORIGIN_NAMES, kgText, sar } from "./labels";
import { GENERAL_PACKING, packingForItems } from "./packing";
import { PhotoSlot } from "./PhotoSlot";
import { useRun } from "./use-run";

interface BoxState {
  label: string;
  weight: string;
  l: string;
  w: string;
  h: string;
  part: string | null;
  inside: string | null;
  closed: string | null;
}

const EMPTY_BOX: BoxState = { label: "", weight: "", l: "", w: "", h: "", part: null, inside: null, closed: null };

const MANUAL = "__manual";

/**
 * «أنشئ الشحنة» يدوياً (برومت v3.0 §5.5، والملحق أ 6.2 و10.4 و10.9 و10.14): الناقل (من المعرّفين أو اسم يدوي)
 * ورقم التتبع ورابطه، والكراتين بأوزانها وأبعادها وصورها الثلاث، وإرشاد التغليف حسب بنود الطلب. لا تُحفظ
 * بلا الصور والوزن: الزر معطّل ويقول وش ينقص، والقاعدة ترفض مرة ثانية. القيمة المصرّحة بها لا تتجاوز حد
 * مسؤولية الناقل من بطاقته. شحنة واحدة لطلب العميل من مصدره الواحد.
 */
export function NewShipmentForm({ context }: { context: NewShipmentContext }) {
  const href = useAdminHref();
  const router = useRouter();
  const { run, pending, error, field } = useRun();
  const [carrierId, setCarrierId] = useState(context.carriers[0]?.id ?? MANUAL);
  const [carrierName, setCarrierName] = useState("");
  const [tracking, setTracking] = useState("");
  const [docNo, setDocNo] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [lane, setLane] = useState<"parcel" | "freight">("parcel");
  const [office, setOffice] = useState("");
  const [expected, setExpected] = useState("");
  const [declared, setDeclared] = useState("");
  const [boxes, setBoxes] = useState<BoxState[]>([{ ...EMPTY_BOX }]);

  const carrier = context.carriers.find((c) => c.id === carrierId) ?? null;
  const guidance = useMemo(() => packingForItems(context.items), [context.items]);

  const parsedBoxes = boxes.map((b) => {
    const weight = parseGrams(b.weight);
    const l = parseCm(b.l);
    const w = parseCm(b.w);
    const h = parseCm(b.h);
    const dims = [l, w, h];
    const dimsOk = dims.every((d) => d === null) || dims.every((d) => d !== null && !Number.isNaN(d));
    return { weight, l, w, h, dimsOk };
  });

  const missing: string[] = [];
  if (!carrier && carrierName.trim().length < 2) missing.push("اسم شركة الشحن");
  if (!tracking.trim() && !docNo.trim()) missing.push("رقم التتبع (أو رقم وثيقة النقل)");
  boxes.forEach((b, i) => {
    const p = parsedBoxes[i];
    const n = boxes.length > 1 ? ` (كرتون ${i + 1})` : "";
    if (p.weight == null || Number.isNaN(p.weight)) missing.push(`وزن الكرتون${n}`);
    if (!p.dimsOk) missing.push(`الأبعاد الثلاثة كاملة${n}`);
    if (!b.part) missing.push(`صورة القطعة${n}`);
    if (!b.inside) missing.push(`صورة القطعة داخل الكرتون بحشوها${n}`);
    if (!b.closed) missing.push(`صورة الكرتون مغلقاً${n}`);
  });
  const declaredHalalas = parseHalalas(declared);
  const declaredBad = declared.trim() !== "" && Number.isNaN(declaredHalalas);
  const limitIssue = declaredBad ? null : declaredValueIssue(declaredHalalas, carrier?.liability_limit ?? null);
  if (declaredBad) missing.push("القيمة المصرّحة بها بالريال");
  if (limitIssue) missing.push("قيمة مصرّحة ضمن حد الناقل");
  const trackingUrlBad = trackingUrl.trim() !== "" && !/^https:\/\//i.test(trackingUrl.trim());
  if (trackingUrlBad) missing.push("رابط تتبع يبدأ بـ https");

  /** وزن الكرتون كما يحتسبه الناقل، ومساره حسب حدّي بطاقته */
  const hints = boxes.map((_, i) => {
    const p = parsedBoxes[i];
    if (p.weight == null || Number.isNaN(p.weight)) return null;
    const hasDims = p.l != null && p.w != null && p.h != null;
    const measure = { length_cm: p.l ?? 0, width_cm: p.w ?? 0, height_cm: p.h ?? 0, weight_g: p.weight };
    const chargeable = hasDims && carrier?.divisor ? packageChargeableKg(measure, carrier.divisor, null) : p.weight / 1000;
    const suggested = hasDims
      ? packageLane(measure, { max_weight_kg: carrier?.max_weight_kg, max_side_cm: carrier?.max_side_cm, divisor: carrier?.divisor, step: null })
      : null;
    return { chargeable, suggested };
  });
  const suggestsFreight = hints.some((h) => h?.suggested === "freight");

  function update(i: number, patch: Partial<BoxState>) {
    setBoxes((prev) => prev.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (missing.length) return;
    run(
      () =>
        createShipmentAction({
          order: context.order.code,
          kind: "customer",
          origin_id: context.order.origin_id,
          carrier_id: carrier ? carrier.id : null,
          carrier_name: carrier ? null : carrierName.trim(),
          lane,
          tracking_number: tracking.trim() || null,
          transport_doc_no: docNo.trim() || null,
          tracking_url: trackingUrl.trim() || null,
          freight_office: office.trim() || null,
          declared_value: declaredHalalas,
          expected_at: expected ? `${expected}T12:00:00+03:00` : null,
          packages: boxes.map((b, i) => ({
            box_label: b.label.trim() || null,
            length_cm: parsedBoxes[i].l,
            width_cm: parsedBoxes[i].w,
            height_cm: parsedBoxes[i].h,
            weight_g: parsedBoxes[i].weight ?? 0,
            photo_part_media_id: b.part ?? "",
            photo_inside_media_id: b.inside ?? "",
            photo_closed_media_id: b.closed ?? "",
          })),
        }),
      "أنشأنا الشحنة، ورقم التتبع يظهر للعميل في «طلباتي»",
      (res) => router.push(href(`/shipping/${res.shipment_id}`)),
    );
  }

  const isFreightCarrier = carrier?.kind === "freight" || lane === "freight";

  return (
    <form onSubmit={submit} className="adm-sh-form" noValidate>
      <section className="card adm-sh-section" aria-labelledby="ns-ship">
        <h2 id="ns-ship" className="adm-sh-h2">الناقل والتتبع</h2>
        <FormRow cols={2}>
          <Field label="شركة الشحن" required>
            {(p) => (
              <select {...p} className="input" value={carrierId} onChange={(e) => setCarrierId(e.target.value)}>
                {context.carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value={MANUAL}>ناقل آخر: اكتب اسمه</option>
              </select>
            )}
          </Field>
          {!carrier ? (
            <Field label="اسم الناقل" required>{(p) => <input {...p} className="input" value={carrierName} onChange={(e) => setCarrierName(e.target.value)} maxLength={60} />}</Field>
          ) : (
            <Field label="المصدر">{() => <p className="adm-sh-static">{ORIGIN_NAMES[context.order.origin_id ?? ""] ?? context.order.origin_id ?? "—"}</p>}</Field>
          )}
        </FormRow>
        {context.carriers.length === 0 ? (
          <p className="adm-cell-sub">ما فيه ناقلون معرّفون: اكتب اسم الناقل يدوياً. القائد يضيف الناقلين وبطاقاتهم من «المدن والناقلون».</p>
        ) : null}
        <FormRow cols={2}>
          <Field label="رقم التتبع" required={!isFreightCarrier} error={field === "tracking_number" ? error : null}>
            {(p) => <input {...p} className="input ltr-input" value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={60} />}
          </Field>
          <Field label="رابط التتبع" optional hint="إن تركته نبنيه من قالب الناقل" error={trackingUrlBad ? "الرابط يبدأ بـ https" : null}>
            {(p) => <input {...p} className="input ltr-input" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} placeholder="https://" />}
          </Field>
        </FormRow>
        <FormRow cols={3}>
          <Field label="المسار">
            {(p) => (
              <select {...p} className="input" value={lane} onChange={(e) => setLane(e.target.value as "parcel" | "freight")}>
                <option value="parcel">طرد</option>
                <option value="freight">نقل مدن</option>
              </select>
            )}
          </Field>
          {isFreightCarrier ? (
            <>
              <Field label="رقم وثيقة النقل" optional>{(p) => <input {...p} className="input ltr-input" value={docNo} onChange={(e) => setDocNo(e.target.value)} />}</Field>
              <Field label="مكتب الاستلام" optional>{(p) => <input {...p} className="input" value={office} onChange={(e) => setOffice(e.target.value)} />}</Field>
            </>
          ) : null}
          <Field label="الوصول المتوقع" optional>{(p) => <input {...p} className="input ltr-input" type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />}</Field>
        </FormRow>
        {suggestsFreight && lane === "parcel" ? (
          <p className="adm-sh-note" role="status">
            كرتون يتجاوز حد وزن أو طول الطرد في بطاقة الناقل: المسار الأنسب «نقل مدن».{" "}
            <button type="button" className="btn btn-ghost" onClick={() => setLane("freight")}>غيّر المسار لنقل مدن</button>
          </p>
        ) : null}
        <Field
          label="القيمة المصرّحة بها (ريال)"
          optional
          hint={carrier?.liability_limit != null ? `حد مسؤولية الناقل: ${sar(carrier.liability_limit)}` : "حد المسؤولية غير معبّأ في بطاقة الناقل، فما فيه قيد"}
          error={limitIssue}
        >
          {(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={declared} onChange={(e) => setDeclared(e.target.value)} />}
        </Field>
      </section>

      <section className="card adm-sh-section" aria-labelledby="ns-pack">
        <h2 id="ns-pack" className="adm-sh-h2">إرشاد التغليف</h2>
        {guidance.length ? (
          <ul className="adm-sh-guide">
            {guidance.map((g) => <li key={g.label}><strong>{g.label}:</strong> {g.text}</li>)}
          </ul>
        ) : null}
        <ul className="adm-sh-guide">
          {GENERAL_PACKING.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </section>

      {boxes.map((b, i) => {
        const hint = hints[i];
        return (
          <section key={i} className="card adm-sh-section" aria-labelledby={`ns-box-${i}`}>
            <div className="adm-sh-attn-top">
              <h2 id={`ns-box-${i}`} className="adm-sh-h2">كرتون {boxes.length > 1 ? <span className="num">{i + 1}</span> : null}</h2>
              {boxes.length > 1 ? (
                <button type="button" className="btn btn-ghost" onClick={() => setBoxes((prev) => prev.filter((_, j) => j !== i))}>احذف الكرتون</button>
              ) : null}
            </div>
            <FormRow cols={4}>
              <Field label="الوزن (كجم)" required>{(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={b.weight} onChange={(e) => update(i, { weight: e.target.value })} />}</Field>
              <Field label="الطول (سم)" optional>{(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={b.l} onChange={(e) => update(i, { l: e.target.value })} />}</Field>
              <Field label="العرض (سم)" optional>{(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={b.w} onChange={(e) => update(i, { w: e.target.value })} />}</Field>
              <Field label="الارتفاع (سم)" optional>{(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={b.h} onChange={(e) => update(i, { h: e.target.value })} />}</Field>
            </FormRow>
            {hint ? (
              <p className="adm-cell-sub">
                الوزن المحتسب عند الناقل: <span className="num">{kgText(Math.round(hint.chargeable * 1000))}</span>
                {hint.suggested === "freight" ? <> · <Chip tone="wait">يتجاوز حد الطرد</Chip></> : null}
              </p>
            ) : null}
            <div className="adm-sh-photos">
              <PhotoSlot label="1. صورة القطعة" hint="القطعة وحدها قبل التغليف" alt={`صورة القطعة، ${context.order.code}`} mediaId={b.part} onChange={(id) => update(i, { part: id })} />
              <PhotoSlot label="2. القطعة داخل الكرتون" hint="بحشوها وحمايتها" alt={`القطعة داخل الكرتون، ${context.order.code}`} mediaId={b.inside} onChange={(id) => update(i, { inside: id })} />
              <PhotoSlot label="3. الكرتون مغلقاً" hint="والبوليصة عليه" alt={`الكرتون مغلقاً، ${context.order.code}`} mediaId={b.closed} onChange={(id) => update(i, { closed: id })} />
            </div>
          </section>
        );
      })}
      <button type="button" className="btn btn-secondary" onClick={() => setBoxes((prev) => [...prev, { ...EMPTY_BOX }])} disabled={boxes.length >= 20}>
        أضف كرتوناً
      </button>

      <div className="adm-sh-submit" role="group" aria-label="حفظ الشحنة">
        {missing.length ? (
          <p className="adm-sh-note" id="ns-missing">
            لا تُحفظ الشحنة قبل: {missing.join("، ")}.
          </p>
        ) : null}
        {error && !field ? <p className="form-error" role="alert">{error}</p> : null}
        <button type="submit" className="btn btn-primary" disabled={pending || missing.length > 0} aria-describedby={missing.length ? "ns-missing" : undefined} aria-busy={pending || undefined}>
          أنشئ الشحنة
        </button>
        <Link className="btn btn-secondary" href={href(`/orders/${context.order.code}`)}>ارجع للطلب</Link>
      </div>
    </form>
  );
}
