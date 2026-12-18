"use client";

import { useState, type FormEvent } from "react";
import { BookingCalendar } from "@/components/booking/BookingCalendar";
import { riyadhWallClock } from "@/components/booking/slots";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { periodOpen, periodSlots } from "@/lib/calendar";
import type { BookingRulesRow } from "@/lib/data/booking";
import type { ServiceGroup } from "@/lib/data/services";
import { resolvePublicPrice, type PublicPrice } from "@/lib/db/prices/resolve";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import { getGaragedVehicles } from "@/lib/garage";
import { clock12, clockParts, periodLabel } from "@/lib/hours";
import { useNow } from "@/lib/local-store";
import { parseDay, slotLabel } from "@/lib/request-format";
import { OTHER_SERVICE_KEY, PROBLEM_MAX, problemValid, selectionToRequest } from "@/lib/request-services";
import type { RequestDraft, SentRequest } from "@/lib/validation/requests";
import type { ChosenVehicle, VehicleCatalog } from "@/lib/vehicle-choice";
import { laborLines, laborLineText, laborPriceLine, laborSummary, priceOrPending } from "./price-text";
import { RequestSent } from "./RequestSent";
import { ServicePicker } from "./ServicePicker";
import { ConsentNote, SubmitLabel, SubmitMessage } from "./SubmitParts";
import { useSubmitRequest } from "./useSubmitRequest";
import { VehicleField, useVehicleChoice } from "./VehicleField";

export interface BookingOffer {
  slug: string;
  /** «تصفية كهرباء أكورد 2013-2017» */
  label: string;
  /** الجودة المختارة في صفحة العرض (أو الأولى إن لم تُذكر) */
  grade: string;
  gradeName: string;
  /** السعر العام للعرض بهذه الجودة (بالهللة)، أو null */
  generalPrice: number | null;
}

const NOTES_MAX = 300;
const NO_SERVICES: readonly string[] = [];
const NO_PRICES: readonly PublicPrice[] = [];

const SENT_SAY = "طلبك في «طلباتي» بحالة «تحت المراجعة»، ويصير «معتمد» بموعده لما يعتمده المشرف.";

/** سيارة الطلب وسجلها في كراجي إن كانت منها — يُرفع لحساب العميل بنفس المعرّف */
export function requestVehicleDraft(vehicle: ChosenVehicle): Pick<RequestDraft, "vehicle" | "garage"> {
  const record = vehicle.vehicle_id ? getGaragedVehicles().find((v) => v.id === vehicle.vehicle_id) : undefined;
  return {
    vehicle: {
      vehicle_id: vehicle.vehicle_id,
      vehicle_slug: vehicle.vehicle_slug,
      generation_id: vehicle.generation_id,
      label: vehicle.vehicle_label,
    },
    garage: record ? [record] : [],
  };
}

/**
 * الحجز بالتقويم: الخدمة (خدمة أو أكثر و«أخرى» بمشكلتها — ServicePicker)، ثم اليوم من التقويم،
 * ثم الفترة، ثم الوقت بضغطة، ثم السيارة والملاحظات، وملخص قبل الإرسال بقائمة الخدمات نفسها وشغل اليد
 * لكل خدمة بسيارة العميل (سعر جيلها، ثم العام، ثم «السعر بعد التأكيد» — قبل السيارة «اختر سيارتك لعرض
 * السعر»). «أرسل طلب الحجز» يطلب الدخول ثم يكتب الطلب في القاعدة «تحت المراجعة» بمعرّف إرسال فريد.
 * من صفحة عرض تصفية (‎?package=‎) يصير طلب ذلك العرض بالجودة المختارة وسعرها، ومن الروابط المسبقة
 * (‎?service=‎ مرة أو أكثر و‎?note=‎) تُختار الخدمات ويُكتب العرَض في الملاحظات، أو في خانة
 * المشكلة مع ‎?service=other‎.
 */
export function BookingForm({
  groups,
  rules,
  catalog,
  deadlines,
  holidays,
  laborPrices = NO_PRICES,
  offerPrices = NO_PRICES,
  vatNote = null,
  initialServices = NO_SERVICES,
  initialProblem = "",
  initialNotes = "",
  vehicleId,
  offer,
}: {
  /** خدمات الحجز مجموعتين: الميزان ثم الكهرباء */
  groups: ServiceGroup[];
  rules: BookingRulesRow;
  /** قائمة منتقي السيارة الموحد */
  catalog: VehicleCatalog;
  /** إعدادات المهل لموعد الرد الفعلي بعد الإرسال */
  deadlines: DeadlineSettings;
  /** أيام العطل «YYYY-MM-DD» في نافذة الحجز: مغلقة في التقويم */
  holidays: readonly string[];
  /** أسعار شغل اليد (العام وتخصيصات الأجيال) — فارغة مع إطفاء «إظهار الأسعار» */
  laborPrices?: readonly PublicPrice[];
  /** أسعار العرض (طلب عرض التصفية) */
  offerPrices?: readonly PublicPrice[];
  /** «شامل الضريبة» ما دام التسجيل سارياً */
  vatNote?: string | null;
  /** الخدمات المختارة مسبقاً بترتيب الرابط (ومنها «other») — من parseBookingPrefill */
  initialServices?: readonly string[];
  /** نص خانة «اكتب المشكلة» مع ‎?service=other‎ */
  initialProblem?: string;
  /** العرَض كما اختاره العميل في /symptoms */
  initialNotes?: string;
  vehicleId?: string;
  offer?: BookingOffer;
}) {
  const services = groups.flatMap((g) => g.services);
  const nowMs = useNow();
  const choice = useVehicleChoice(catalog, { preferredId: vehicleId });
  const { chosen } = choice;
  const { submit: send, sending, error: sendError, dialog } = useSubmitRequest();

  // مفاتيح الخدمات المختارة بترتيب اختيارها، ومنها «other» لخيار «أخرى»
  const [picked, setPicked] = useState<string[]>(() => (offer ? [] : [...initialServices]));
  const [problem, setProblem] = useState(initialProblem.slice(0, PROBLEM_MAX));
  const [day, setDay] = useState<string | null>(null);
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [notes, setNotes] = useState(initialNotes.slice(0, NOTES_MAX));
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<SentRequest | null>(null);

  // التقويم بساعة الحائط في الرياض: «اليوم» و«الغد» كما تتحقق منهما القاعدة، مهما كان توقيت الجهاز
  const now = nowMs > 0 ? riyadhWallClock(nowMs) : null;
  const selection = offer ? null : selectionToRequest(picked, services, problem);
  const otherPicked = picked.includes(OTHER_SERVICE_KEY);
  const problemBad = otherPicked && !problemValid(problem);
  const serviceLabel = offer ? offer.label : (selection?.service_label ?? null);
  const dayDate = day ? parseDay(day) : null;
  const period = rules.periods.find((p) => p.key === periodKey) ?? null;
  const slots = period && dayDate && now ? periodSlots(period, dayDate, now) : [];
  const valid = Boolean(serviceLabel && !problemBad && day && time && chosen);

  // شغل اليد بسيارة العميل: بلا أسعار في الجدول أصلاً لا داعي لطلب السيارة قبل «السعر بعد التأكيد»
  const lines = laborLines(selection?.services ?? [], laborPrices, chosen?.generation_id ?? null);
  const labor = laborSummary(lines, Boolean(chosen) || laborPrices.length === 0);
  const priceLine = laborPriceLine(labor, { hasPrices: laborPrices.length > 0, hasVehicle: Boolean(chosen) });
  const breakdown = labor.state === "priced" || labor.state === "partial" ? lines.length > 1 : false;
  const offerPrice = offer
    ? resolvePublicPrice(offerPrices, { item_type: "tasfiya", item_ref: offer.slug, grade: offer.grade, generation_id: chosen?.generation_id ?? null }).price
    : null;
  const pricedNote = vatNote && (offer ? offerPrice !== null : labor.total !== null) ? vatNote : null;

  function pickDay(next: string) {
    setDay(next);
    // الفترة والوقت يتبعان اليوم: ما يصلح في يوم قد لا يصلح في غيره
    if (now && period && !periodOpen(period, parseDay(next), now)) setPeriodKey(null);
    setTime(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!valid || !chosen || !day || !time || (!offer && !selection)) return;
    send(
      () => {
        const vehicle = requestVehicleDraft(choice.remember() ?? chosen);
        const common = { ...vehicle, slot_date: day, slot_time: time, notes: notes.trim() };
        return offer ? { kind: "tasfiya", offer: offer.slug, grade: offer.grade, ...common } : { kind: "booking", services: picked, problem, ...common };
      },
      setSent,
    );
  }

  if (sent) {
    return (
      <div className="page narrow" style={{ paddingTop: 20 }}>
        <RequestSent request={sent} deadlines={deadlines} say={SENT_SAY} />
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
          <dd>
            {offer ? (
              offer.label
            ) : selection ? (
              <ul className="booking-summary-services">
                {selection.services.map((s) => (
                  <li key={s.sort}>{s.label}</li>
                ))}
              </ul>
            ) : (
              "—"
            )}
          </dd>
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
          <dt>{offer ? "السعر" : "شغل اليد"}</dt>
          <dd className="booking-summary-price">
            {offer ? priceOrPending(offerPrice) : labor.text}
            {breakdown && (
              <ul className="booking-summary-lines">
                {lines.map((l) => (
                  <li key={l.key}>
                    <span>{l.label}</span> <span className="booking-summary-amount">{laborLineText(l)}</span>
                  </li>
                ))}
              </ul>
            )}
            {pricedNote && <span className="booking-summary-vat">{pricedNote}</span>}
          </dd>
        </div>
      </dl>
      <p className="booking-summary-note">
        <Icon name="info" size={16} />
        {offer
          ? "هذا طلب العرض، والاعتماد يوصلك على واتساب."
          : "هذا طلب حجز، والاعتماد يوصلك على واتساب. وإذا احتاجت السيارة قطع، نأكد سعرها معك قبل أي شغل."}
      </p>
      <ConsentNote />
    </aside>
  );

  return (
    <>
      <form id="booking-form" className="page booking" onSubmit={submit} noValidate>
        {offer && (
          <div className="card pkg-booking">
            <span className="pkg-booking-name">{offer.label}</span>
            <span className="pkg-booking-sub">
              الجودة: {offer.gradeName}.{" "}
              {offer.generalPrice === null
                ? `${priceOrPending(null)}: نفحص السيارة أول، ونأكده معك قبل أي شغل.`
                : `السعر ${priceOrPending(offer.generalPrice)}${vatNote ? ` ${vatNote}` : ""}، ونفحص السيارة أول قبل أي شغل.`}
            </span>
          </div>
        )}
        <p className="lead-note" style={{ marginTop: offer ? 14 : 20 }}>
          اختر اليوم والوقت المناسب لك، ونأكد الموعد معك على واتساب قبل اعتماده.
        </p>

        <div className="booking-grid">
          <div className="booking-main">
            {!offer && (
              <ServicePicker
                groups={groups}
                priceLine={priceLine}
                picked={picked}
                onPickedChange={setPicked}
                problem={problem}
                onProblemChange={setProblem}
                showErrors={tried}
              />
            )}

            <fieldset className="form-block choice-set">
              <legend className="label">اليوم</legend>
              {now ? (
                <BookingCalendar rules={rules} now={now} holidays={holidays} value={day} onChange={pickDay} />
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
              <VehicleField catalog={catalog} choice={choice} notListedNote="اكتب سيارتك وحنا نتواصل معك" />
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
        <SubmitMessage error={sendError} />
        <button type="submit" form="booking-form" className="btn btn-primary btn-lg" aria-disabled={!valid || sending} aria-busy={sending || undefined}>
          <Icon name="calendarCheck" size={20} />
          <SubmitLabel sending={sending}>{offer ? "أرسل طلب العرض" : "أرسل طلب الحجز"}</SubmitLabel>
        </button>
      </ActionBar>
      {dialog}
    </>
  );
}
