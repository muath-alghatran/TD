"use client";

import { useState, type FormEvent } from "react";
import { useLoginGate } from "@/components/auth/LoginDialog";
import { BookingCalendar } from "@/components/booking/BookingCalendar";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { periodOpen, periodSlots } from "@/lib/calendar";
import type { BookingRulesRow } from "@/lib/data/booking";
import type { ServiceGroup } from "@/lib/data/services";
import type { VehicleRow } from "@/lib/data/vehicles";
import { createRequest } from "@/lib/demo/requests";
import type { RequestRow } from "@/lib/demo/types";
import { clock12, clockParts, periodLabel } from "@/lib/hours";
import { useGaragedVehicles, useHydrated, useNow } from "@/lib/local-store";
import { parseDay, slotLabel } from "@/lib/request-format";
import { RequestSent } from "./RequestSent";
import { EMPTY_VEHICLE, VehicleField, initialVehicleDraft, rememberVehicle, resolveVehicle, type VehicleDraft } from "./VehicleField";

export interface BookingOffer {
  slug: string;
  /** «تصفية كهرباء أكورد 2013-2017» */
  label: string;
  /** اسم الجودة المختارة في صفحة العرض، أو null */
  gradeName: string | null;
}

const NOTES_MAX = 300;

const SENT_SAY =
  "الرد خلال 12 ساعة كحد أقصى على واتساب. طلبك في «طلباتي» بحالة «تحت المراجعة»، ويصير «معتمد» بموعده لما يعتمده المشرف.";

/**
 * الحجز بالتقويم: الخدمة (مجموعتان بعنوانيهما: الميزان ثم الكهرباء، وتحت كل خدمة «السعر بعد
 * التأكيد»)، ثم اليوم من التقويم، ثم الفترة، ثم الوقت بضغطة، ثم السيارة والملاحظات، وملخص قبل
 * الإرسال. «أرسل طلب الحجز» يطلب الدخول ثم ينشئ طلباً «تحت المراجعة» في المخزن.
 * من صفحة عرض تصفية (‎?package=‎) يصير طلب ذلك العرض بالجودة المختارة، ومن صفحة الأعراض
 * (‎?service=‎ و‎?note=‎) تُختار الخدمة ويُكتب العرَض في الملاحظات.
 */
export function BookingForm({
  groups,
  priceLine,
  rules,
  vehicles,
  initialService,
  initialNotes = "",
  vehicleId,
  offer,
}: {
  /** خدمات الحجز مجموعتين: الميزان ثم الكهرباء */
  groups: ServiceGroup[];
  /** «السعر بعد التأكيد» — النص الموحد من جدول الخدمات */
  priceLine: string;
  rules: BookingRulesRow;
  vehicles: VehicleRow[];
  initialService?: string;
  /** العرَض كما اختاره العميل في /symptoms */
  initialNotes?: string;
  vehicleId?: string;
  offer?: BookingOffer;
}) {
  const services = groups.flatMap((g) => g.services);
  const hydrated = useHydrated();
  const nowMs = useNow();
  const garage = useGaragedVehicles();
  const { requireLogin, dialog } = useLoginGate();

  const [service, setService] = useState<string | null>(
    offer ? "tasfiya" : services.some((s) => s.slug === initialService) ? (initialService as string) : null,
  );
  const [day, setDay] = useState<string | null>(null);
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [draft, setDraft] = useState<VehicleDraft | null>(null);
  const [notes, setNotes] = useState(initialNotes.slice(0, NOTES_MAX));
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<RequestRow | null>(null);

  const now = nowMs > 0 ? new Date(nowMs) : null;
  const vehicleDraft = draft ?? (hydrated ? initialVehicleDraft(garage, vehicleId) : EMPTY_VEHICLE);
  const chosen = resolveVehicle(vehicleDraft, garage, vehicles);
  const serviceRow = services.find((s) => s.slug === service) ?? null;
  const serviceLabel = offer ? offer.label : serviceRow?.name ?? null;
  const dayDate = day ? parseDay(day) : null;
  const period = rules.periods.find((p) => p.key === periodKey) ?? null;
  const slots = period && dayDate && now ? periodSlots(period, dayDate, now) : [];
  const valid = Boolean(serviceLabel && day && time && chosen);

  function pickDay(next: string) {
    setDay(next);
    // الفترة والوقت يتبعان اليوم: ما يصلح في يوم قد لا يصلح في غيره
    if (now && period && !periodOpen(period, parseDay(next), now)) setPeriodKey(null);
    setTime(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid || !chosen || !day || !time || !serviceLabel) return;
    requireLogin(async (user) => {
      const vehicle = rememberVehicle(vehicleDraft, chosen, vehicles, garage);
      const row = await createRequest({
        kind: offer ? "tasfiya" : "booking",
        customer_name: user.name,
        customer_phone: user.phone,
        ...vehicle,
        service_key: offer ? offer.slug : (service as string),
        service_label: serviceLabel,
        slot_date: day,
        slot_time: time,
        notes: notes.trim(),
        details: offer?.gradeName ? [{ label: "الجودة", value: offer.gradeName }] : [],
      });
      setSent(row);
    });
  }

  if (sent) {
    return (
      <div className="page narrow" style={{ paddingTop: 20 }}>
        <RequestSent request={sent} say={SENT_SAY} />
      </div>
    );
  }

  const summary = (
    <aside className="card booking-summary" aria-labelledby="summary-title">
      <h2 id="summary-title" className="booking-summary-title">
        ملخص الطلب
      </h2>
      <dl>
        <div>
          <dt>الخدمة</dt>
          <dd>{serviceLabel ?? "—"}</dd>
        </div>
        <div>
          <dt>السيارة</dt>
          <dd>{chosen?.vehicle_label ?? "—"}</dd>
        </div>
        <div>
          <dt>اليوم</dt>
          <dd>{dayDate ? slotLabel(day, null) : "—"}</dd>
        </div>
        <div>
          <dt>الوقت</dt>
          <dd>{time ? clock12(time) : "—"}</dd>
        </div>
        <div>
          <dt>السعر</dt>
          <dd>{priceLine}</dd>
        </div>
      </dl>
      <p className="booking-summary-note">
        <Icon name="info" size={16} />
        هذا طلب حجز، والاعتماد يوصلك على واتساب.
      </p>
    </aside>
  );

  return (
    <>
      <form id="booking-form" className="page booking" onSubmit={submit} noValidate>
        {offer && (
          <div className="card pkg-booking">
            <span className="pkg-booking-name">{offer.label}</span>
            <span className="pkg-booking-sub">
              {offer.gradeName ? `الجودة: ${offer.gradeName}. ` : ""}السعر بعد الفحص، ونأكده معك قبل أي شغل.
            </span>
          </div>
        )}
        <p className="lead-note" style={{ marginTop: offer ? 14 : 20 }}>
          اختر اليوم والوقت المناسب لك، ونأكد الموعد معك على واتساب قبل اعتماده.
        </p>

        <div className="booking-grid">
          <div className="booking-main">
            {!offer && (
              <fieldset className="form-block choice-set svc-groups">
                <legend className="label">الخدمة</legend>
                {/* المجموعتان بنفس اسم الراديو، فالأسهم تنتقل بين كل الخدمات كمجموعة واحدة */}
                {groups.map((g) => (
                  <Choice<string>
                    key={g.key}
                    legend={g.name}
                    name="service"
                    value={service}
                    onChange={setService}
                    variant="cards"
                    className="services-choice svc-group"
                    options={g.services.map((s) => ({
                      value: s.slug,
                      label: s.name,
                      hint: (
                        <>
                          {s.hint}
                          <span className="svc-price">{priceLine}</span>
                        </>
                      ),
                    }))}
                  />
                ))}
                {tried && !service && (
                  <p className="form-error" role="alert">
                    اختر الخدمة.
                  </p>
                )}
              </fieldset>
            )}

            <fieldset className="form-block choice-set">
              <legend className="label">اليوم</legend>
              {now ? (
                <BookingCalendar rules={rules} now={now} value={day} onChange={pickDay} />
              ) : (
                <div className="cal cal-skeleton" aria-hidden="true" />
              )}
              {tried && !day && (
                <p className="form-error" role="alert">
                  اختر اليوم من التقويم.
                </p>
              )}
            </fieldset>

            {dayDate && now && (
              <div className="form-block">
                <Choice<string>
                  legend="الفترة"
            name="period"
                  variant="split"
                  value={periodKey}
                  onChange={(k) => {
                    setPeriodKey(k);
                    setTime(null);
                  }}
                  options={rules.periods.map((p) => ({
                    value: p.key,
                    label: p.name,
                    hint: periodLabel(p),
                    disabled: !periodOpen(p, dayDate, now),
                  }))}
                />
              </div>
            )}

            {period && dayDate && (
              <div className="form-block">
                <Choice<string>
                  legend="الوقت"
            name="time"
                  value={time}
                  onChange={setTime}
                  variant="seg"
                  options={slots.map((s) => {
                    const c = clockParts(s.time);
                    return {
                      value: s.time,
                      label: (
                        <>
                          <span className="t-data">{c.time}</span> {c.period}
                        </>
                      ),
                      disabled: s.past,
                    };
                  })}
                />
                <p className="hint">آخر موعد {clock12(rules.periods[rules.periods.length - 1].slots.at(-1) ?? "19:30")}.</p>
              </div>
            )}
            {tried && day && !time && (
              <p className="form-error" role="alert">
                اختر الفترة والوقت.
              </p>
            )}

            <div className="form-block">
              {hydrated && (
                <VehicleField
                  vehicles={vehicles}
                  garage={garage}
                  draft={vehicleDraft}
                  onChange={setDraft}
                  notListedNote="اكتب سيارتك وحنا نتواصل معك"
                />
              )}
              {tried && !chosen && (
                <p className="form-error" role="alert">
                  اختر سيارتك أو اكتبها.
                </p>
              )}
            </div>

            <div className="form-block">
              <label className="label" htmlFor="booking-notes">
                ملاحظات <span style={{ fontWeight: 400, color: "var(--muted)" }}>(اختياري)</span>
              </label>
              <textarea
                id="booking-notes"
                name="notes"
                autoComplete="off"
                className="textarea"
                rows={3}
                maxLength={NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="صف المشكلة، مثل: السيارة تسحب يمين، أو البطارية تفضى بسرعة"
              />
            </div>
          </div>
          {summary}
        </div>
      </form>

      <ActionBar>
        <button type="submit" form="booking-form" className="btn btn-primary btn-lg" aria-disabled={!valid}>
          <Icon name="calendarCheck" size={20} />
          {offer ? "أرسل طلب العرض" : "أرسل طلب الحجز"}
        </button>
      </ActionBar>
      {dialog}
    </>
  );
}
