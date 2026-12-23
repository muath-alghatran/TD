"use client";

import Link from "next/link";
import { useState } from "react";
import { arrivalCheckAction, markCheckedAction, recordEventAction, updateShipmentAction } from "@/lib/actions/admin/shipping";
import type { ShipmentDetail } from "@/lib/db/admin/shipping";
import { FINAL_SHIPMENT_STATUSES, SHIPMENT_STATUSES, SHIPMENT_TRANSITIONS, type ShipmentStatus } from "@/lib/domain/transitions";
import { riyadhDate } from "@/lib/domain/working-hours";
import { Chip } from "../kit/Chip";
import { useConfirm } from "../kit/ConfirmDialog";
import { DetailLayout, DetailSection, Facts } from "../kit/DetailLayout";
import { Field, FormRow } from "../kit/Field";
import { LockedValue } from "../kit/LockedValue";
import { Timeline, type TimelineEvent } from "../kit/Timeline";
import { formatDay, formatDayTime } from "../kit/time";
import { useAdminHref } from "../shell/AdminHref";
import { ClaimBox } from "./ClaimBox";
import { SHIPMENT_KIND_LABELS, SHIPMENT_STATUS_TONE, attentionReason, kgText, shipmentStatusLabel, sar } from "./labels";
import { useRun } from "./use-run";

/** الآن بتوقيت الرياض بصيغة حقل datetime-local */
function nowRiyadhLocal(): string {
  const d = new Date(Date.now() + 3 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

const EVENT_STATUSES: readonly ShipmentStatus[] = SHIPMENT_STATUSES.filter((s) => s !== "created");

/**
 * صفحة الشحنة (برومت v3.0 §5.5): الحالة والتتبع والكراتين بصورها، وتسجيل الأحداث يدوياً بالانتقالات
 * المسموحة («تعذّر التسليم» ثم «خرجت للتوصيل» مقبولة)، والحدث الأقدم من آخر حالة يُحفظ «متأخر» ولا يغيّرها،
 * والحالة النهائية يغيّرها القائد وحده بتأكيد، و«وصلت سليمة؟» ومطالبة الناقل. ورقم التتبع يظهر للعميل في «طلباتي».
 */
export function ShipmentDetailView({
  detail,
  photoUrls,
  isLeader,
  canShip,
}: {
  detail: ShipmentDetail;
  photoUrls: Record<string, string>;
  isLeader: boolean;
  canShip: boolean;
}) {
  const href = useAdminHref();
  const { shipment: s, request } = detail;
  const final = FINAL_SHIPMENT_STATUSES.includes(s.status);

  const events: TimelineEvent[] = detail.events.map((e) => ({
    id: e.id,
    at: e.at,
    title: (
      <>
        {e.status ? shipmentStatusLabel(e.status) : `حالة ناقل غير معروفة: ${e.raw_status ?? "—"}`}
        {e.late ? " (متأخر)" : ""}
      </>
    ),
    actor: e.actor ? { name: detail.actors[e.actor] ?? "موظف" } : null,
    detail: [e.location, e.late ? "وصل بعد حالة أحدث: محفوظ ولا يغيّر الحالة" : null, e.source !== "manual" ? "من الناقل" : null].filter(Boolean).join(" · ") || undefined,
    tone: e.late || e.status === null ? "muted" : "default",
  }));

  return (
    <DetailLayout
      title={<span className="num">{request?.code ?? SHIPMENT_KIND_LABELS[s.kind]}</span>}
      kind={SHIPMENT_KIND_LABELS[s.kind]}
      status={
        <>
          <Chip tone={SHIPMENT_STATUS_TONE[s.status]}>{shipmentStatusLabel(s.status)}</Chip>
          {detail.stale ? <Chip tone="wait">بلا حركة أيام</Chip> : null}
        </>
      }
      back={{ href: href("/shipping"), label: "الشحن" }}
      timeline={<Timeline events={events} label="أحداث الشحنة" empty="ما فيه أحداث: أول حدث يسجَّل من الناقل أو يدوياً." />}
    >
      {request?.needs_attention ? (
        <p className="adm-sh-note" role="status">
          <strong>{attentionReason(request.needs_attention).title}.</strong> {attentionReason(request.needs_attention).next}{" "}
          <Link href={href("/shipping/attention")}>افتح «تحتاج تدخل»</Link>
        </p>
      ) : null}

      <DetailSection title="الشحنة">
        <Facts
          items={[
            { label: "الطلب", value: request ? <Link href={href(`/orders/${request.code}`)} className="num">{request.code}</Link> : "—" },
            { label: "العميل", value: request?.customer_name },
            { label: "المدينة", value: detail.city_name },
            { label: "الناقل", value: s.carrier_name },
            {
              label: "رقم التتبع",
              value: s.tracking_number ? (
                detail.tracking_link ? (
                  <a href={detail.tracking_link} target="_blank" rel="noopener noreferrer" dir="ltr" className="num">{s.tracking_number}</a>
                ) : (
                  <span dir="ltr" className="num">{s.tracking_number}</span>
                )
              ) : null,
            },
            { label: "وثيقة النقل", value: s.transport_doc_no ? <span dir="ltr" className="num">{s.transport_doc_no}</span> : null },
            { label: "مكتب الاستلام", value: s.freight_office },
            { label: "المسار", value: s.lane === "freight" ? "نقل مدن" : "طرد" },
            { label: "الوزن المحتسب", value: s.chargeable_weight_g != null ? kgText(s.chargeable_weight_g) : null },
            { label: "القيمة المصرّحة", value: s.declared_value != null ? <span className="num">{sar(s.declared_value)}</span> : null },
            { label: "الوصول المتوقع", value: s.expected_at ? formatDay(s.expected_at) : null },
            { label: "آخر مراجعة للتتبع", value: s.last_checked_at ? formatDayTime(s.last_checked_at) : "ما راجعتها بعد" },
            {
              label: "تكلفة الشحنة",
              value: isLeader ? (detail.cost != null ? <span className="num">{sar(detail.cost)}</span> : null) : <LockedValue reason="للقائد وحده">—</LockedValue>,
            },
          ]}
        />
        {detail.tracking_link ? (
          <a className="btn btn-secondary" href={detail.tracking_link} target="_blank" rel="noopener noreferrer">افتح تتبع الناقل</a>
        ) : (
          <p className="adm-cell-sub">ما فيه رابط تتبع: أضف الرابط من التعديل تحت.</p>
        )}
      </DetailSection>

      <DetailSection title={`الكراتين (${detail.packages.length})`}>
        {detail.packages.length === 0 ? <p className="adm-cell-sub">ما فيه كراتين مسجلة.</p> : null}
        <ul className="adm-sh-pkgs">
          {detail.packages.map((p, i) => (
            <li key={p.id} className="card adm-sh-pkg">
              <strong>{p.box_label ?? `كرتون ${i + 1}`}</strong>
              <span className="adm-cell-sub">
                {kgText(p.weight_g)}
                {p.length_cm && p.width_cm && p.height_cm ? ` · ${p.length_cm}×${p.width_cm}×${p.height_cm} سم` : ""}
              </span>
              {p.items.length ? <span className="adm-cell-sub">{p.items.map((it) => `${it.label}${it.quantity > 1 ? ` ×${it.quantity}` : ""}`).join("، ")}</span> : null}
              <div className="adm-sh-pkg-photos">
                {([
                  ["القطعة", p.photo_part_media_id],
                  ["داخل الكرتون", p.photo_inside_media_id],
                  ["مغلقاً", p.photo_closed_media_id],
                ] as const).map(([label, id]) =>
                  photoUrls[id] ? (
                    // رابط مؤقت موقّع من الحاوية الخاصة، لا يمر بمحسّن الصور
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={id} src={photoUrls[id]} alt={`${label}، كرتون ${i + 1}`} width={160} height={120} loading="lazy" />
                  ) : (
                    <span key={id} className="adm-cell-sub">{label}: الصورة غير متاحة</span>
                  ),
                )}
              </div>
            </li>
          ))}
        </ul>
      </DetailSection>

      {canShip ? (
        <>
          <EventForm detail={detail} isLeader={isLeader} final={final} />
          <TrackingForm detail={detail} />
        </>
      ) : null}

      {request ? (
        <DetailSection title="وصلت سليمة؟">
          {detail.arrival_checks.length === 0 ? (
            <p className="adm-cell-sub">ما سجّل العميل وصول الشحنة بعد. بعد التسليم يوصله سؤال «وصلت سليمة؟» برسالة.</p>
          ) : (
            <ul className="adm-sh-claim-list">
              {detail.arrival_checks.map((a) => (
                <li key={a.id}>
                  <Chip tone={a.ok && a.cartons_received >= a.cartons_expected ? "ok" : "spec"}>
                    {a.ok && a.cartons_received >= a.cartons_expected ? "وصلت سليمة" : a.ok ? "وصلت ناقصة" : "وصلت تالفة"}
                  </Chip>{" "}
                  وصل <span className="num">{a.cartons_received}</span> من <span className="num">{a.cartons_expected}</span> كراتين · {formatDayTime(a.at)} · {a.actor_type === "customer" ? "العميل" : "موظف"}
                  {a.note ? <span className="adm-cell-sub"> — {a.note}</span> : null}
                </li>
              ))}
            </ul>
          )}
          {canShip ? <ArrivalForm code={request.code} expected={detail.packages.length} /> : null}
        </DetailSection>
      ) : null}

      <DetailSection title="مطالبة الناقل">
        <ClaimBox shipmentId={s.id} claims={detail.claims} defaultKind={s.status === "lost" ? "loss" : "damage"} carrierCard={detail.carrier?.card ?? null} />
      </DetailSection>
    </DetailLayout>
  );
}

function EventForm({ detail, isLeader, final }: { detail: ShipmentDetail; isLeader: boolean; final: boolean }) {
  const { run, pending, error } = useRun();
  const { confirm, dialog } = useConfirm();
  const s = detail.shipment;
  const allowed = new Set<string>([s.status, ...SHIPMENT_TRANSITIONS[s.status]]);
  const [status, setStatus] = useState<ShipmentStatus>((SHIPMENT_TRANSITIONS[s.status][0] as ShipmentStatus | undefined) ?? s.status);
  const [at, setAt] = useState(nowRiyadhLocal);
  const [location, setLocation] = useState("");
  const [force, setForce] = useState(false);
  const permitted = force || allowed.has(status);
  const older = s.status_at ? new Date(`${at}:00+03:00`).getTime() < new Date(s.status_at).getTime() : false;

  async function submit() {
    const lines = [
      `الحالة: ${shipmentStatusLabel(status)}، بوقت ${at.replace("T", " ")} بتوقيت الرياض.`,
      older ? "الوقت أقدم من آخر حالة: يُحفظ «متأخر» في السجل ولا يغيّر الحالة الحالية." : "تتغير حالة الشحنة إلى هذي الحالة.",
    ];
    if (force) lines.push("تغيير يدوي لحالة نهائية: يُسجَّل باسمك.");
    if (status === "delivered") lines.push("«سُلّمت» تنقل الطلب إلى «تم التسليم» ويُرسل للعميل «وصلت سليمة؟».");
    const ok = await confirm({ title: "سجّل حدث الشحنة؟", details: lines, confirmLabel: "سجّل الحدث", tone: force ? "danger" : "default", acknowledge: force ? "فهمت أني أغيّر حالة نهائية" : undefined });
    if (!ok) return;
    run(() => recordEventAction({ shipment_id: s.id, status, at: `${at}:00+03:00`, location: location.trim() || null, force }), "سجّلنا الحدث");
  }

  return (
    <DetailSection title="سجّل حدثاً يدوياً">
      {final && !isLeader ? <p className="adm-cell-sub">الشحنة انتهت: تغيير حالتها للقائد وحده.</p> : null}
      <fieldset className="adm-sh-fieldset" disabled={pending || (final && !isLeader)}>
        <FormRow cols={3}>
          <Field label="الحالة الجديدة" required>
            {(p) => (
              <select {...p} className="input" value={status} onChange={(e) => setStatus(e.target.value as ShipmentStatus)}>
                {EVENT_STATUSES.map((st) => (
                  <option key={st} value={st} disabled={!force && !allowed.has(st)}>
                    {shipmentStatusLabel(st)}
                    {!force && !allowed.has(st) ? " (غير مسموح الآن)" : ""}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="وقت الحدث عند الناقل" required hint="بتوقيت الرياض">
            {(p) => <input {...p} className="input ltr-input" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />}
          </Field>
          <Field label="الموقع" optional>
            {(p) => <input {...p} className="input" value={location} maxLength={120} onChange={(e) => setLocation(e.target.value)} />}
          </Field>
        </FormRow>
        {isLeader && final ? (
          <label className="adm-check"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> تغيير يدوي لحالة نهائية (للقائد)</label>
        ) : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button type="button" className="btn btn-primary" onClick={submit} disabled={!permitted || !at}>سجّل الحدث</button>
      </fieldset>
      {dialog}
    </DetailSection>
  );
}

function TrackingForm({ detail }: { detail: ShipmentDetail }) {
  const { run, pending, error } = useRun();
  const s = detail.shipment;
  const [tracking, setTracking] = useState(s.tracking_number ?? "");
  const [url, setUrl] = useState(s.tracking_url ?? "");
  const [expected, setExpected] = useState(s.expected_at ? riyadhDate(s.expected_at) : "");
  return (
    <DetailSection title="التتبع">
      <fieldset className="adm-sh-fieldset" disabled={pending}>
        <FormRow cols={3}>
          <Field label="رقم التتبع">{(p) => <input {...p} className="input ltr-input" value={tracking} onChange={(e) => setTracking(e.target.value)} />}</Field>
          <Field label="رابط التتبع" optional>{(p) => <input {...p} className="input ltr-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />}</Field>
          <Field label="الوصول المتوقع" optional>{(p) => <input {...p} className="input ltr-input" type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />}</Field>
        </FormRow>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="adm-sh-attn-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              run(
                () => updateShipmentAction({ shipment_id: s.id, tracking_number: tracking.trim() || null, tracking_url: url.trim(), expected_at: expected ? `${expected}T12:00:00+03:00` : null }),
                "حفظنا بيانات التتبع",
              )
            }
          >
            احفظ التتبع
          </button>
          <button type="button" className="btn btn-primary" onClick={() => run(() => markCheckedAction({ shipment_id: s.id }), "سجّلنا مراجعة التتبع")}>
            راجعت التتبع اليوم
          </button>
        </div>
      </fieldset>
    </DetailSection>
  );
}

function ArrivalForm({ code, expected }: { code: string; expected: number }) {
  const { run, pending, error } = useRun();
  const { confirm, dialog } = useConfirm();
  const [received, setReceived] = useState(String(expected));
  const [ok, setOk] = useState(true);
  const [note, setNote] = useState("");
  const n = Number(received.replace(/[^0-9]/g, ""));
  async function submit() {
    const incomplete = n < expected || !ok;
    const yes = await confirm({
      title: "سجّل وصول الشحنة نيابة عن العميل؟",
      details: [
        `وصل ${n} من ${expected} كراتين، والحالة ${ok ? "سليمة" : "تالفة"}.`,
        incomplete ? "الطلب يُفتح له «تحتاج تدخل» ولا يُغلق." : "الشحنة تُسجَّل وصلت سليمة.",
      ],
      confirmLabel: "سجّل الوصول",
    });
    if (yes) run(() => arrivalCheckAction({ order: code, cartons_received: n, ok, note: note.trim() || null }), "سجّلنا الوصول");
  }
  return (
    <fieldset className="adm-sh-fieldset" disabled={pending}>
      <legend>سجّل الوصول بنفسك (اتصال أو رسالة من العميل)</legend>
      <FormRow cols={3}>
        <Field label={`الكراتين اللي وصلت (من ${expected})`}>{(p) => <input {...p} className="input ltr-input" inputMode="numeric" value={received} onChange={(e) => setReceived(e.target.value)} />}</Field>
        <Field label="الحالة">
          {(p) => (
            <select {...p} className="input" value={ok ? "ok" : "bad"} onChange={(e) => setOk(e.target.value === "ok")}>
              <option value="ok">سليمة</option>
              <option value="bad">فيها تلف</option>
            </select>
          )}
        </Field>
        <Field label="ملاحظة" optional>{(p) => <input {...p} className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />}</Field>
      </FormRow>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button type="button" className="btn btn-secondary" onClick={submit} disabled={received.trim() === ""}>سجّل الوصول</button>
      {dialog}
    </fieldset>
  );
}
