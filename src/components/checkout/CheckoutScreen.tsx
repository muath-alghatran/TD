"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLoginGate } from "@/components/auth/LoginDialog";
import { refreshCustomer, useCustomer } from "@/components/auth/session-client";
import { refreshCart, removeOrderedLines, useCart } from "@/components/cart/cart-store";
import { useOrderTables } from "@/components/cart/useOrderTables";
import { newIdempotencyKey } from "@/components/requests/useSubmitRequest";
import { RequestSent } from "@/components/requests/RequestSent";
import { SENDING_LABEL } from "@/components/requests/texts";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { myAddresses, submitCheckout } from "@/lib/actions/checkout";
import type { BookingRulesRow } from "@/lib/data/booking";
import { cartLineKey, toCartItem } from "@/lib/db/orders/cart";
import { buildOrderPreview, CITY_PAUSED_TEXT, FULFILLMENT_LABEL, VIN_HINT_TEXT, type OrderPreview } from "@/lib/db/orders/preview";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import type { Fulfillment } from "@/lib/domain/types";
import { useNow } from "@/lib/local-store";
import {
  checkoutSchema,
  MARKETING_CONSENT_TEXT,
  normalizeVin,
  orderIssues,
  ORDER_MESSAGES_CONSENT_TEXT,
  type SavedAddress,
  type SentOrder,
} from "@/lib/validation/order";
import { AddressFields, EMPTY_ADDRESS, type AddressForm } from "./AddressFields";
import { CityField } from "./CityField";
import { IstimaraUpload } from "./IstimaraUpload";
import { OrderSummary } from "./OrderSummary";
import { SlotPicker } from "./SlotPicker";

const FULFILLMENT_HINT: Readonly<Record<Fulfillment, string>> = {
  fit: "نركّبها عندنا في موعد تختاره من التقويم",
  pickup: "تمر المركز وتستلمها بعد ما نبلغك",
  ship: "تُشحن لمدينتك، والرسوم حسب المدينة وحجم الكرتون",
  local: "نوصلها لك داخل حائل",
};

const SENT_SAY = "طلبك في «طلباتي» بحالة «تحت المراجعة»، ونرسل لك التأكيد والمبلغ ورابط الدفع على واتساب.";
const NETWORK_ERROR = "تعذّر الاتصال، جرّب مرة ثانية.";

function Skeleton() {
  return <div className="card cart-skeleton" aria-hidden="true" />;
}

function addressOf(saved: SavedAddress): AddressForm {
  return {
    recipient_name: saved.recipient_name,
    recipient_phone: saved.recipient_phone,
    district: saved.district,
    short_address: saved.short_address,
    street: saved.street,
    building_number: saved.building_number,
    additional_number: saved.additional_number,
    postal_code: saved.postal_code,
    notes: saved.notes,
  };
}

/**
 * إتمام الطلب (برومت v3.0 §4.3 و§4.4 والملحق ب 5.2): طريقة الاستلام للطلب كله (تركيب بموعد، استلام،
 * توصيل لمدينتك، داخل حائل) من fulfillmentOptions، والقطعة التي لا تُشحن تمنع التوصيل مع سببها. المدينة
 * والعنوان ورقم الهيكل (أو صورة الاستمارة) للتوصيل، والملخص برسوم شحن رقم واحد والوعد. موافقة رسائل
 * الطلب إلزامية وتُحفظ بنصها، والتسويق خانة منفصلة غير محددة. الإرسال بمعرّف فريد وحالة «جارٍ الإرسال»:
 * ضغطتان = طلب واحد. المعاينة هنا للعرض، والقاعدة تعيد حساب السعر والرسوم عند الإرسال.
 */
export function CheckoutScreen({ deadlines, rules, holidays }: { deadlines: DeadlineSettings; rules: BookingRulesRow; holidays: readonly string[] }) {
  const cart = useCart();
  const user = useCustomer();
  const nowMs = useNow();
  const { requireLogin, dialog } = useLoginGate();
  const table = useOrderTables(cart.items, cart.ready);

  const [fulfillment, setFulfillment] = useState<Fulfillment | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [address, setAddress] = useState<AddressForm>(EMPTY_ADDRESS);
  const [slotDay, setSlotDay] = useState<string | null>(null);
  const [slotTime, setSlotTime] = useState<string | null>(null);
  const [vin, setVin] = useState("");
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [savedPick, setSavedPick] = useState<string>("new");
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverField, setServerField] = useState<string | null>(null);
  const [sent, setSent] = useState<{ order: SentOrder; paid: number | null } | null>(null);
  const busy = useRef(false);
  const keyRef = useRef<{ key: string; body: string } | null>(null);

  useEffect(() => {
    void refreshCart();
  }, []);
  // العناوين المحفوظة للداخل، واسمه وجواله مكان المستلم إن لم يكتب بعد
  useEffect(() => {
    if (!user) return;
    let alive = true;
    myAddresses().then((rows) => {
      if (alive) setSaved(rows);
    });
    return () => {
      alive = false;
    };
  }, [user]);

  const preview: OrderPreview | null = useMemo(() => {
    if (!table.tables) return null;
    const at = nowMs > 0 ? nowMs : null;
    const base = buildOrderPreview(table.tables, { items: cart.items, fulfillment: null, city_id: null, at });
    const usable = fulfillment && base.options.some((o) => o.key === fulfillment && o.visible && o.available) ? fulfillment : null;
    return usable ? buildOrderPreview(table.tables, { items: cart.items, fulfillment: usable, city_id: cityId, at }) : base;
  }, [table.tables, cart.items, fulfillment, cityId, nowMs]);

  const effective: Fulfillment | null = preview && fulfillment && preview.options.some((o) => o.key === fulfillment && o.visible && o.available) ? fulfillment : null;
  const delivery = effective === "ship" || effective === "local";
  const orderableKeys = useMemo(() => new Set(preview?.orderable.map((l) => l.key) ?? []), [preview]);

  function buildInput() {
    return {
      items: cart.items.filter((i) => orderableKeys.has(cartLineKey(i))).map(toCartItem),
      fulfillment: effective,
      city_id: effective === "ship" ? cityId : null,
      address: delivery ? address : null,
      slot_date: effective === "fit" ? slotDay : null,
      slot_time: effective === "fit" ? slotTime : null,
      vin: delivery && preview?.needs_vin ? normalizeVin(vin) || null : null,
      istimara_media_id: delivery && preview?.needs_vin ? mediaId : null,
      notes: notes.trim() || null,
      consent: consent ? (true as const) : false,
      marketing,
    };
  }

  const parsed = checkoutSchema.safeParse({ ...buildInput(), idempotency_key: "check-0000" });
  const issues = parsed.success ? [] : orderIssues(parsed.error);
  const errors: Record<string, string | undefined> = {};
  if (tried) for (const i of issues) errors[i.field] = i.message;
  if (serverField && serverError) errors[serverField] = serverError;
  const err = (field: string) => errors[field] ?? null;

  function pickSaved(id: string) {
    setSavedPick(id);
    const row = saved.find((s) => s.id === id);
    if (row) {
      setAddress(addressOf(row));
      if (effective === "ship") setCityId(row.city_id);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    setServerError(null);
    setServerField(null);
    if (busy.current || !preview || !parsed.success) return;
    const input = buildInput();
    requireLogin(async () => {
      if (busy.current) return;
      busy.current = true;
      setSending(true);
      const body = JSON.stringify(input);
      if (keyRef.current?.body !== body) keyRef.current = { key: newIdempotencyKey(), body };
      try {
        const result = await submitCheckout({ ...input, idempotency_key: keyRef.current.key });
        if (result.ok) {
          keyRef.current = null;
          removeOrderedLines([...orderableKeys]);
          setSent({ order: result.request, paid: result.request.total });
          return;
        }
        setServerError(result.error);
        setServerField(result.field ?? null);
        if (result.code === "not_authenticated") void refreshCustomer();
      } catch {
        setServerError(NETWORK_ERROR);
      } finally {
        busy.current = false;
        setSending(false);
      }
    });
  }

  if (sent) {
    const waiting = sent.order.awaiting_since !== null;
    return (
      <div className="page narrow co-page">
        <RequestSent request={sent.order} deadlines={deadlines} say={SENT_SAY} />
        {waiting && (
          <p className="memo">
            <b>ينقص طلبك رقم الهيكل.</b> ارسله لنا أو ارفع صورة الاستمارة من صفحة الطلب، ونبدأ بعدها.
          </p>
        )}
      </div>
    );
  }
  if (!cart.ready || (cart.items.length > 0 && table.status === "loading")) {
    return (
      <div className="page narrow co-page">
        <Skeleton />
      </div>
    );
  }
  if (cart.items.length === 0) {
    return (
      <div className="page narrow co-page">
        <section className="card cart-empty">
          <h2 className="cart-empty-title">سلتك فاضية</h2>
          <p className="hint">أضف قطعة للسلة أول، وبعدها تتمم الطلب هنا.</p>
          <Link href="/parts" className="btn btn-primary btn-lg">
            تصفح قطع الغيار
          </Link>
        </section>
      </div>
    );
  }
  if (table.status === "failed" || !preview) {
    return (
      <div className="page narrow co-page">
        <div className="card cart-empty" role="alert">
          <p>تعذّر تحميل بيانات الطلب.</p>
          <button type="button" className="btn btn-secondary" onClick={table.retry}>
            حاول مرة ثانية
          </button>
        </div>
      </div>
    );
  }

  const shipBlocked = preview.shipping.state === "blocked" && effective === "ship";
  const firstIssue = tried ? (issues[0]?.message ?? null) : null;
  const canSubmit = preview.orderable.length > 0 && !sending;

  return (
    <>
      <form id="checkout-form" className="page narrow co-page" onSubmit={submit} noValidate aria-label="إتمام الطلب">
        {preview.lines.length > preview.orderable.length && (
          <p className="form-error" role="alert">
            في السلة بنود غير متاحة، لن تدخل في الطلب.{" "}
            <Link href="/cart" className="sec-link">
              راجع السلة
            </Link>
          </p>
        )}

        <section className="co-block" aria-labelledby="co-ful">
          <h2 id="co-ful" className="co-h">
            طريقة الاستلام
          </h2>
          <Choice<Fulfillment>
            legend="طريقة الاستلام"
            hideLegend
            variant="cards"
            name="fulfillment"
            value={effective}
            onChange={(f) => {
              setFulfillment(f);
              // اسم العميل وجواله مكان المستلم إن لم يكتب غيرهما
              if (user && (f === "ship" || f === "local")) {
                setAddress((a) => (a.recipient_name || a.recipient_phone ? a : { ...a, recipient_name: user.name, recipient_phone: user.phone }));
              }
              setServerError(null);
            }}
            options={preview.options
              .filter((o) => o.visible)
              .map((o) => ({
                value: o.key,
                label: FULFILLMENT_LABEL[o.key],
                hint: o.available ? FULFILLMENT_HINT[o.key] : (o.reason ?? "غير متاحة لهذا الطلب"),
                disabled: !o.available,
              }))}
          />
          {err("fulfillment") && (
            <p className="form-error" role="alert">
              {err("fulfillment")}
            </p>
          )}
          {tried && !effective && !err("fulfillment") && (
            <p className="form-error" role="alert">
              اختر طريقة الاستلام.
            </p>
          )}
        </section>

        {effective === "fit" && (
          <section className="co-block" aria-labelledby="co-slot">
            <h2 id="co-slot" className="co-h">
              موعد التركيب
            </h2>
            <SlotPicker
              rules={rules}
              holidays={holidays}
              day={slotDay}
              time={slotTime}
              onChange={(d, t) => {
                setSlotDay(d);
                setSlotTime(t);
              }}
              error={err("slot_date")}
            />
          </section>
        )}

        {effective === "ship" && (
          <section className="co-block" aria-labelledby="co-city">
            <h2 id="co-city" className="co-h">
              مدينة التوصيل
            </h2>
            {table.tables && (
              <CityField
                cities={table.tables.cities}
                value={cityId}
                onChange={setCityId}
                error={err("city_id")}
                unavailableNote={preview.shipping.reason === "city_paused" ? CITY_PAUSED_TEXT : null}
              />
            )}
            {shipBlocked && preview.shipping.reason !== "city_paused" && preview.shipping.message && (
              <p className="form-error" role="alert">
                {preview.shipping.message}
              </p>
            )}
          </section>
        )}

        {delivery && (
          <section className="co-block" aria-labelledby="co-addr">
            <h2 id="co-addr" className="co-h">
              عنوان التوصيل
            </h2>
            {saved.length > 0 && (
              <Choice<string>
                legend="عناويني"
                variant="cards"
                name="saved-address"
                value={savedPick}
                onChange={pickSaved}
                options={[
                  ...saved.map((s) => ({ value: s.id, label: s.recipient_name, hint: `${s.district} · ${s.short_address}` })),
                  { value: "new", label: "عنوان جديد" },
                ]}
              />
            )}
            <AddressFields
              value={address}
              onChange={(next) => {
                setAddress({ ...next, short_address: next.short_address.toUpperCase() });
                setSavedPick("new");
              }}
              errors={errors}
            />
            {err("address") && (
              <p className="form-error" role="alert">
                {err("address")}
              </p>
            )}
          </section>
        )}

        {delivery && preview.needs_vin && (
          <section className="co-block" aria-labelledby="co-vin">
            <h2 id="co-vin" className="co-h">
              رقم هيكل السيارة
            </h2>
            <div className="form-block">
              <label className="label" htmlFor="co-vin-input">
                رقم الهيكل (17 خانة)
              </label>
              <input
                id="co-vin-input"
                className="input vin"
                value={vin}
                onChange={(e) => setVin(e.target.value.toUpperCase())}
                maxLength={30}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={err("vin") ? true : undefined}
                aria-describedby={err("vin") ? "co-vin-err" : "co-vin-hint"}
              />
              {err("vin") ? (
                <p className="form-error" id="co-vin-err" role="alert">
                  {err("vin")}
                </p>
              ) : (
                <p className="hint" id="co-vin-hint">
                  {VIN_HINT_TEXT}
                </p>
              )}
            </div>
            <IstimaraUpload mediaId={mediaId} onChange={setMediaId} />
          </section>
        )}

        <OrderSummary preview={preview} fulfillment={effective} />

        <section className="co-block" aria-labelledby="co-notes">
          <h2 id="co-notes" className="co-h">
            ملاحظات
          </h2>
          <div className="form-block">
            <label className="label" htmlFor="co-notes-input">
              ملاحظات على الطلب <span className="co-opt">(اختياري)</span>
            </label>
            <textarea id="co-notes-input" className="textarea" rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />
            {err("notes") && (
              <p className="form-error" role="alert">
                {err("notes")}
              </p>
            )}
          </div>
          <div className="co-consents">
            <label className="co-check">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                aria-invalid={err("consent") ? true : undefined}
                aria-describedby={err("consent") ? "co-consent-err" : undefined}
              />
              <span>{ORDER_MESSAGES_CONSENT_TEXT}</span>
            </label>
            {err("consent") && (
              <p className="form-error" id="co-consent-err" role="alert">
                {err("consent")}
              </p>
            )}
            <label className="co-check">
              <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
              <span>{MARKETING_CONSENT_TEXT}</span>
            </label>
          </div>
          <p className="memo">
            <b>ما تدفع شي الحين.</b> نراجع الطلب ونرسل لك التأكيد والمبلغ ورابط الدفع على واتساب.
          </p>
        </section>
      </form>
      <ActionBar>
        {(serverError && !serverField) || firstIssue ? (
          <p className="form-error actionbar-msg" role="alert">
            {serverError && !serverField ? serverError : firstIssue}
          </p>
        ) : null}
        <button type="submit" form="checkout-form" className="btn btn-primary btn-lg" aria-disabled={!canSubmit} disabled={sending}>
          <Icon name="send" size={18} />
          {sending ? SENDING_LABEL : "أرسل الطلب"}
        </button>
      </ActionBar>
      {dialog}
    </>
  );
}
