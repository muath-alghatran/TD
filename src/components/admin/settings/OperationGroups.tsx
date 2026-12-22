"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { SettingsData } from "@/lib/db/admin/settings";
import { INVOICE_TYPE_LABELS, invoiceType, type VatSettings } from "@/lib/domain/vat";
import { parseSarField, sarFieldOf } from "@/lib/validation/admin/settings";
import { Field, FormRow } from "../kit/Field";
import { useAdminHref } from "../shell/AdminHref";
import { GroupCard, type BuildResult, type FieldErrors } from "./GroupCard";
import { HoursEditor, hoursDraft, hoursValue, readNumber, TextInput, Toggle, type HoursDraft } from "./fields";

type Props = { data: SettingsData };
const text = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

/* ───────────── الحجز والمهل ───────────── */

export function BookingForm({ data }: Props) {
  const v = data.values;
  const [f, setF] = useState({
    alignment: text(v.slot_capacity.alignment),
    electrical: text(v.slot_capacity.electrical),
    offset: text(v.outside_hours_offset_hours),
    reply: text(v.reply_window_hours),
    pay: text(v.payment_window_hours),
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  function build(): BuildResult {
    const bad: FieldErrors = {};
    const values = {
      slot_capacity: {
        alignment: readNumber(f.alignment, "slot_capacity.alignment", bad),
        electrical: readNumber(f.electrical, "slot_capacity.electrical", bad),
      },
      outside_hours_offset_hours: readNumber(f.offset, "outside_hours_offset_hours", bad, { required: true }),
      reply_window_hours: readNumber(f.reply, "reply_window_hours", bad, { required: true }),
      payment_window_hours: readNumber(f.pay, "payment_window_hours", bad, { required: true }),
    };
    return Object.keys(bad).length > 0 ? { errors: bad } : { values };
  }
  return (
    <GroupCard
      group="booking"
      title="سعة المواعيد والمهل"
      description="كم حجز يتسع له الموعد الواحد لكل مجموعة خدمة، ومهلة الرد والدفع، وما يحصل لطلب وصل خارج الدوام."
      updatedAt={data.updatedAt.reply_window_hours ?? data.updatedAt.slot_capacity ?? null}
      saveLabel="احفظ السعة والمهل"
      confirmTitle="حفظ سعة المواعيد والمهل"
      confirmDetails={() => [
        `سعة الموعد: ميزان وعضلات السيارة ${f.alignment.trim() || "بلا حد"}، الكهرباء ${f.electrical.trim() || "بلا حد"}`,
        `مهلة الرد على الطلب ${f.reply} ساعة، ومهلة الدفع ${f.pay} ساعة`,
        `الطلب الواصل خارج الدوام: أول دوام تالٍ + ${f.offset} ساعة`,
        "الطلبات الجديدة تأخذ المهل الجديدة، وعبارة «نرد عليك خلال» في الموقع تتحدث",
      ]}
      build={build}
      onErrors={setErrors}
    >
      <FormRow cols={2}>
        <TextInput label="سعة الموعد: الميزان وعضلات السيارة" value={f.alignment} onChange={set("alignment")} error={errors["slot_capacity.alignment"]} ltr inputMode="numeric" optional hint="فارغ = بلا حد" />
        <TextInput label="سعة الموعد: الكهرباء" value={f.electrical} onChange={set("electrical")} error={errors["slot_capacity.electrical"]} ltr inputMode="numeric" optional hint="فارغ = بلا حد" />
      </FormRow>
      <FormRow cols={3}>
        <TextInput label="مهلة الرد (ساعات)" value={f.reply} onChange={set("reply")} error={errors.reply_window_hours} ltr inputMode="numeric" hint="الوعد المكتوب للعميل" />
        <TextInput label="مهلة الدفع (ساعات)" value={f.pay} onChange={set("pay")} error={errors.payment_window_hours} ltr inputMode="numeric" hint="من «أرسلتها»" />
        <TextInput label="إزاحة خارج الدوام (ساعات)" value={f.offset} onChange={set("offset")} error={errors.outside_hours_offset_hours} ltr inputMode="numeric" hint="تُضاف على أول دوام تالٍ" />
      </FormRow>
    </GroupCard>
  );
}

/* ───────────── إظهار الأسعار والعربون ───────────── */

export function PricingForm({ data }: Props) {
  const v = data.values;
  const [show, setShow] = useState(v.show_prices);
  const [deposit, setDeposit] = useState(text(v.deposit_percent));
  const [errors, setErrors] = useState<FieldErrors>({});
  function build(): BuildResult {
    const bad: FieldErrors = {};
    const d = readNumber(deposit, "deposit_percent", bad);
    return Object.keys(bad).length > 0 ? { errors: bad } : { values: { show_prices: show, deposit_percent: d } };
  }
  return (
    <GroupCard
      group="pricing"
      title="إظهار الأسعار والعربون"
      updatedAt={data.updatedAt.show_prices ?? data.updatedAt.deposit_percent ?? null}
      saveLabel="احفظ الأسعار والعربون"
      confirmTitle="حفظ إظهار الأسعار والعربون"
      confirmDetails={() => [
        show ? "الأسعار تظهر للعميل في الموقع" : "الأسعار تختفي من الموقع ويظهر «السعر بعد التأكيد»",
        deposit.trim() === "" ? "خيار العربون مخفي عند الاعتماد" : `العربون ${deposit}% من المبلغ يظهر خياراً عند الاعتماد`,
        "لا عربون لطلب التوصيل: يُدفع كاملاً",
      ]}
      build={build}
      onErrors={setErrors}
    >
      <Toggle label="أظهر الأسعار للعميل" checked={show} onChange={setShow} hint="مطفأ: كل الأسعار في الموقع تصير «السعر بعد التأكيد»." />
      <TextInput label="نسبة العربون (%)" optional value={deposit} onChange={setDeposit} error={errors.deposit_percent} ltr inputMode="numeric" hint="فارغة: يختفي خيار العربون عند الاعتماد. لا عربون لطلب التوصيل." />
    </GroupCard>
  );
}

/* ───────────── التوصيل ───────────── */

export function DeliveryForm({ data }: Props) {
  const href = useAdminHref();
  const v = data.values;
  const [city, setCity] = useState(v.city_delivery_enabled);
  const [local, setLocal] = useState(v.local_delivery_enabled);
  const [vin, setVin] = useState(v.vin_required_for_delivery);
  const [free, setFree] = useState(sarFieldOf(v.free_shipping_threshold));
  const [exempt, setExempt] = useState<string[]>(data.vinExempt);
  const [errors, setErrors] = useState<FieldErrors>({});
  const bySystem = useMemo(() => {
    const out = data.systems.map((s) => ({ ...s, types: data.partTypes.filter((t) => t.system === s.key) }));
    const rest = data.partTypes.filter((t) => t.system === null || !data.systems.some((s) => s.key === t.system));
    return rest.length > 0 ? [...out, { key: "other", name: "أخرى", types: rest }] : out;
  }, [data.systems, data.partTypes]);

  function build(): BuildResult {
    const bad: FieldErrors = {};
    const t = parseSarField(free);
    if (t !== null && Number.isNaN(t)) bad.free_shipping_threshold = "حد الشحن المجاني بالريال: أرقام فقط، وهللتان على الأكثر";
    return Object.keys(bad).length > 0
      ? { errors: bad }
      : { values: { city_delivery_enabled: city, local_delivery_enabled: local, vin_required_for_delivery: vin, free_shipping_threshold: t, vin_exempt_types: exempt } };
  }
  const toggleType = (key: string) => setExempt((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  return (
    <GroupCard
      group="delivery"
      title="التوصيل"
      description={
        <>
          الشرائح السعرية للسطحة تُعدَّل من <Link className="adm-pr-link" href={href("/prices/tow")}>أسعار السطحة</Link>، والمدن والناقلون ومواعيد الاستلام من{" "}
          <Link className="adm-pr-link" href={href("/shipping/cities")}>المدن والناقلين</Link>.
        </>
      }
      updatedAt={data.updatedAt.city_delivery_enabled ?? data.updatedAt.vin_required_for_delivery ?? null}
      saveLabel="احفظ التوصيل"
      confirmTitle="حفظ إعدادات التوصيل"
      confirmDetails={() => [
        city ? "التوصيل للمدن مفعّل: العميل يختار مدينته عند طلب القطع" : "التوصيل للمدن مطفأ: القطع تُستلم من المركز فقط",
        local ? "التوصيل داخل حائل مفعّل" : "التوصيل داخل حائل مطفأ",
        vin ? `رقم الهيكل إلزامي للتوصيل، ويُعفى ${exempt.length} نوع` : "رقم الهيكل غير إلزامي للتوصيل",
        free.trim() === "" ? "الشحن المجاني مطفأ" : `الشحن مجاني للطلب من ${free} ر.س`,
        "الطلبات الجديدة فقط تتأثر، والمعتمدة تبقى برسومها",
      ]}
      tone={city ? "default" : "danger"}
      build={build}
      onErrors={setErrors}
    >
      <Toggle label="التوصيل للمدن" checked={city} onChange={setCity} hint="مطفأ في الإنتاج حتى تجهز الشحن، ومفعّل في التجربة." />
      <Toggle label="التوصيل داخل حائل" checked={local} onChange={setLocal} hint="مطفأ: توصيل داخل المدينة غير متاح." />
      <Toggle label="رقم الهيكل إلزامي للتوصيل" checked={vin} onChange={setVin} hint="العميل يكتبه أو يصوّر الاستمارة قبل اعتماد الطلب." />
      {vin ? (
        <details className="adm-set-details">
          <summary>أنواع القطع المعفاة من رقم الهيكل {exempt.length > 0 ? `(${exempt.length})` : ""}</summary>
          {data.partTypes.length === 0 ? <p className="hint">ما فيه أنواع قطع.</p> : null}
          {bySystem.map((s) => (
            <fieldset key={s.key} className="adm-set-fieldset">
              <legend>{s.name}</legend>
              <div className="adm-set-citygrid">
                {s.types.map((t) => (
                  <label key={t.key} className="adm-check">
                    <input type="checkbox" checked={exempt.includes(t.key)} onChange={() => toggleType(t.key)} />
                    <span>{t.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </details>
      ) : null}
      <TextInput label="حد الشحن المجاني (ر.س)" optional value={free} onChange={setFree} error={errors.free_shipping_threshold} ltr inputMode="decimal" hint="فارغ = مطفأ. الطلب بهذا المبلغ فأكثر رسوم شحنه صفر." />
      <Field label="الأنواع المعفاة الحالية" hint="الإعفاء يُحفظ مع التوصيل بزر الحفظ.">
        {() => <p className="adm-set-static">{exempt.length === 0 ? "ما فيه أنواع معفاة" : `${exempt.length} نوع`}</p>}
      </Field>
    </GroupCard>
  );
}

/* ───────────── الضريبة ───────────── */

export function VatForm({ data }: Props) {
  const v = data.values.vat;
  const [mode, setMode] = useState<"registered" | "unregistered">(v.mode);
  const [number, setNumber] = useState(v.vat_number ?? "");
  const [date, setDate] = useState(v.deregistration_effective_date ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const draft = (): VatSettings => ({ mode, vat_number: number.trim() || null, deregistration_effective_date: date || null });
  const typeNow = INVOICE_TYPE_LABELS[invoiceType(new Date(), draft())];
  return (
    <GroupCard
      group="vat"
      title="التسجيل الضريبي ونوع الفاتورة"
      description="يغيّر نوع الفواتير الجديدة فقط. سعر العميل لا يتغير، والفواتير الصادرة تبقى كما صدرت."
      updatedAt={data.updatedAt.vat ?? null}
      saveLabel="احفظ الإعداد الضريبي"
      confirmTitle="حفظ الإعداد الضريبي"
      confirmDetails={() => [
        `الوضع: ${mode === "registered" ? "مسجّل في ضريبة القيمة المضافة" : "غير مسجّل"}`,
        mode === "registered" ? `الرقم الضريبي ${number.trim()}` : "لا رقم ضريبي في الفواتير",
        date ? `تاريخ سريان الإلغاء ${date}: من هذا اليوم تصدر «فاتورة مبيعات» للفواتير الجديدة` : "ما فيه تاريخ سريان إلغاء",
        `نوع الفاتورة التي تصدر الآن: ${typeNow}`,
        "الفواتير السابقة لا تتغير، وأي تصحيح بإشعار دائن",
      ]}
      tone="danger"
      build={() => ({ values: { mode, vat_number: number, deregistration_effective_date: date === "" ? null : date } })}
      onErrors={setErrors}
    >
      <Field label="وضع التسجيل">
        {(p) => (
          <select {...p} className="input" value={mode} onChange={(e) => setMode(e.target.value as "registered" | "unregistered")}>
            <option value="unregistered">غير مسجّل (فاتورة مبيعات)</option>
            <option value="registered">مسجّل (فاتورة ضريبية مبسطة)</option>
          </select>
        )}
      </Field>
      <FormRow cols={2}>
        <TextInput label="الرقم الضريبي" optional={mode !== "registered"} value={number} onChange={setNumber} error={errors.vat_number} ltr inputMode="numeric" maxLength={15} hint="15 رقماً يبدأ وينتهي بـ3" />
        <Field label="تاريخ سريان إلغاء التسجيل" optional error={errors.deregistration_effective_date} hint="فارغ حتى يصدر قرار الهيئة. به يتبدّل نوع الفواتير الجديدة.">
          {(p) => <input {...p} className="input" type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </FormRow>
      <p className="adm-set-static">نوع الفاتورة التي تصدر الآن بهذا الإعداد: <strong>{typeNow}</strong></p>
    </GroupCard>
  );
}

/* ───────────── الإرجاع والتأخير ───────────── */

export function ReturnsForm({ data }: Props) {
  const v = data.values;
  const [f, setF] = useState({ days: text(v.return_days), damage: text(v.damage_report_hours), stale: text(v.stale_shipment_days) });
  const [credit, setCredit] = useState(v.late_credit.enabled);
  const [amount, setAmount] = useState(sarFieldOf(v.late_credit.amount));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  function build(): BuildResult {
    const bad: FieldErrors = {};
    const amountValue = parseSarField(amount);
    if (amountValue !== null && Number.isNaN(amountValue)) bad["late_credit.amount"] = "اكتب المبلغ بالريال: أرقام فقط";
    const values = {
      return_days: readNumber(f.days, "return_days", bad, { required: true }),
      damage_report_hours: readNumber(f.damage, "damage_report_hours", bad, { required: true }),
      stale_shipment_days: readNumber(f.stale, "stale_shipment_days", bad, { required: true }),
      late_credit: { enabled: credit, amount: Number.isNaN(amountValue) ? null : amountValue },
    };
    return Object.keys(bad).length > 0 ? { errors: bad } : { values };
  }
  return (
    <GroupCard
      group="returns"
      title="الإرجاع والتلف والتأخير"
      updatedAt={data.updatedAt.return_days ?? data.updatedAt.late_credit ?? null}
      saveLabel="احفظ الإرجاع والتأخير"
      confirmTitle="حفظ الإرجاع والتلف والتأخير"
      confirmDetails={() => [
        `مدة الإرجاع ${f.days} يوم من الاستلام، وبلاغ التلف السريع ${f.damage} ساعة`,
        `شحنة بلا حركة ${f.stale} أيام عمل تظهر في «اليوم» للمراجعة`,
        credit ? `تعويض التأخير مفعّل بمبلغ ${amount} ر.س لكل طلب تأخر وعده لسبب منا` : "تعويض التأخير مطفأ",
        "سياسة الإرجاع المنشورة تقرأ المدة الجديدة",
      ]}
      build={build}
      onErrors={setErrors}
    >
      <FormRow cols={3}>
        <TextInput label="مدة الإرجاع (أيام)" value={f.days} onChange={set("days")} error={errors.return_days} ltr inputMode="numeric" hint="من الاستلام" />
        <TextInput label="مدة بلاغ التلف السريع (ساعات)" value={f.damage} onChange={set("damage")} error={errors.damage_report_hours} ltr inputMode="numeric" />
        <TextInput label="شحنة بلا حركة (أيام عمل)" value={f.stale} onChange={set("stale")} error={errors.stale_shipment_days} ltr inputMode="numeric" />
      </FormRow>
      <Toggle label="تعويض التأخير" checked={credit} onChange={setCredit} hint="إضافة على «ألغِ واسترد»، ولا يُصرف لتأخير سببه العميل. مطفأ في البداية." />
      {credit ? <TextInput label="مبلغ التعويض (ر.س)" value={amount} onChange={setAmount} error={errors["late_credit.amount"]} ltr inputMode="decimal" /> : null}
    </GroupCard>
  );
}

/* ───────────── الوزن والتجهيز ───────────── */

export function WeightForm({ data }: Props) {
  const v = data.values;
  const [f, setF] = useState({ div: text(v.volumetric_divisor), step: text(v.weight_rounding_kg), parcel: text(v.max_parcel_kg), hail: text(v.cutoff_prep_hours.hail), riyadh: text(v.cutoff_prep_hours.riyadh) });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  function build(): BuildResult {
    const bad: FieldErrors = {};
    const values = {
      volumetric_divisor: readNumber(f.div, "volumetric_divisor", bad, { required: true }),
      weight_rounding_kg: readNumber(f.step, "weight_rounding_kg", bad, { required: true }),
      max_parcel_kg: readNumber(f.parcel, "max_parcel_kg", bad, { required: true }),
      cutoff_prep_hours: { hail: readNumber(f.hail, "cutoff_prep_hours.hail", bad), riyadh: readNumber(f.riyadh, "cutoff_prep_hours.riyadh", bad) },
    };
    return Object.keys(bad).length > 0 ? { errors: bad } : { values };
  }
  return (
    <GroupCard
      group="weight"
      title="الوزن الحجمي وتجهيز الطلب"
      updatedAt={data.updatedAt.volumetric_divisor ?? data.updatedAt.cutoff_prep_hours ?? null}
      saveLabel="احفظ الوزن والتجهيز"
      confirmTitle="حفظ الوزن الحجمي والتجهيز"
      confirmDetails={() => [
        `الوزن المحتسب لرسوم العميل: أكبر من الفعلي والحجمي (÷ ${f.div}) مقرَّباً لأعلى بخطوة ${f.step} كجم`,
        `الطرد فوق ${f.parcel} كجم يتحول لنقل مدن`,
        `مدة التجهيز لساعة القطع: حائل ${f.hail.trim() || "غير محددة"}، الرياض ${f.riyadh.trim() || "غير محددة"}`,
        "رسوم الطلبات الجديدة ووعد التوصيل يُحسبان بالقيم الجديدة",
      ]}
      build={build}
      onErrors={setErrors}
    >
      <FormRow cols={3}>
        <TextInput label="معامل الوزن الحجمي" value={f.div} onChange={set("div")} error={errors.volumetric_divisor} ltr inputMode="numeric" hint="الطول×العرض×الارتفاع (سم) ÷ المعامل" />
        <TextInput label="خطوة التقريب (كجم)" value={f.step} onChange={set("step")} error={errors.weight_rounding_kg} ltr inputMode="decimal" />
        <TextInput label="حد الطرد (كجم)" value={f.parcel} onChange={set("parcel")} error={errors.max_parcel_kg} ltr inputMode="numeric" hint="فوقه نقل مدن" />
      </FormRow>
      <FormRow cols={2}>
        <TextInput label="مدة التجهيز لساعة القطع: مخزون حائل (ساعات)" optional value={f.hail} onChange={set("hail")} error={errors["cutoff_prep_hours.hail"]} ltr inputMode="decimal" hint="فارغة: بلا ساعة قطع" />
        <TextInput label="مدة التجهيز لساعة القطع: مخزون الرياض (ساعات)" optional value={f.riyadh} onChange={set("riyadh")} error={errors["cutoff_prep_hours.riyadh"]} ltr inputMode="decimal" hint="فارغة: بلا ساعة قطع" />
      </FormRow>
    </GroupCard>
  );
}

/* ───────────── مندوب الرياض ───────────── */

export function AgentForm({ data }: Props) {
  const v = data.values;
  const [has, setHas] = useState(v.agent_hours !== null);
  const [hours, setHours] = useState<HoursDraft>(() => hoursDraft(v.agent_hours ?? { closed_weekdays: [5], periods: [] }));
  const [reply, setReply] = useState(text(v.agent_reply_hours));
  const [errors, setErrors] = useState<FieldErrors>({});
  function build(): BuildResult {
    const bad: FieldErrors = {};
    const r = readNumber(reply, "agent_reply_hours", bad, { required: true });
    return Object.keys(bad).length > 0 ? { errors: bad } : { values: { agent_hours: has ? hoursValue(hours) : null, agent_reply_hours: r } };
  }
  return (
    <GroupCard
      group="agent"
      title="مندوب الرياض"
      updatedAt={data.updatedAt.agent_hours ?? data.updatedAt.agent_reply_hours ?? null}
      saveLabel="احفظ دوام المندوب"
      confirmTitle="حفظ دوام مندوب الرياض ومهلة رده"
      confirmDetails={() => [
        has ? `دوام المندوب: ${hours.periods.length} فترة، وإجازة ${hours.closed.length} يوم` : "دوام المندوب غير محدد (المهلة تُحسب بدوام المركز)",
        `مهلة رد المندوب ${reply} ساعة من دوامه`,
        "مهام المندوب الجديدة تأخذ المهلة الجديدة",
      ]}
      build={build}
      onErrors={setErrors}
    >
      <Toggle label="للمندوب دوام محدد" checked={has} onChange={setHas} hint="غير مفعّل: مهلة رده تُحسب بدوام المركز." />
      {has ? <HoursEditor idPrefix="agent" legend="دوام المندوب" draft={hours} onChange={setHours} errors={errors} errorPrefix="agent_hours" /> : null}
      <TextInput label="مهلة رد المندوب (ساعات من دوامه)" value={reply} onChange={setReply} error={errors.agent_reply_hours} ltr inputMode="numeric" />
    </GroupCard>
  );
}

/* ───────────── التنبيهات والخصوصية ───────────── */

export function AlertsForm({ data }: Props) {
  const v = data.values;
  const [margin, setMargin] = useState(text(v.margin_alert_percent));
  const [from, setFrom] = useState(v.quiet_hours.from);
  const [to, setTo] = useState(v.quiet_hours.to);
  const [days, setDays] = useState(text(v.istimara_retention_days));
  const [errors, setErrors] = useState<FieldErrors>({});
  function build(): BuildResult {
    const bad: FieldErrors = {};
    const values = {
      margin_alert_percent: readNumber(margin, "margin_alert_percent", bad),
      quiet_hours: { from, to },
      istimara_retention_days: readNumber(days, "istimara_retention_days", bad, { required: true }),
    };
    return Object.keys(bad).length > 0 ? { errors: bad } : { values };
  }
  return (
    <GroupCard
      group="alerts"
      title="التنبيهات والخصوصية"
      updatedAt={data.updatedAt.margin_alert_percent ?? data.updatedAt.quiet_hours ?? null}
      saveLabel="احفظ التنبيهات"
      confirmTitle="حفظ التنبيهات والخصوصية"
      confirmDetails={() => [
        margin.trim() === "" ? "تنبيه الهامش مطفأ" : `المشرف يُنبَّه حين ينزل هامش بند عن ${margin}%`,
        `ساعات بلا تذكيرات للعملاء: من ${from} إلى ${to}`,
        `صورة الاستمارة تُحذف بعد ${days} يوماً من مطابقتها`,
        "الصور المحذوفة لا تُسترجع",
      ]}
      build={build}
      onErrors={setErrors}
    >
      <TextInput label="حد تنبيه الهامش للمشرف (%)" optional value={margin} onChange={setMargin} error={errors.margin_alert_percent} ltr inputMode="decimal" hint="فارغ: بلا تنبيه. المشرف يرى التنبيه بلا أرقام التكلفة." />
      <FormRow cols={2}>
        <TextInput label="ساعات بلا تذكيرات: من" value={from} onChange={setFrom} error={errors["quiet_hours.from"]} ltr inputMode="numeric" placeholder="22:00" />
        <TextInput label="ساعات بلا تذكيرات: إلى" value={to} onChange={setTo} error={errors["quiet_hours.to"]} ltr inputMode="numeric" placeholder="08:00" />
      </FormRow>
      <TextInput label="حذف صورة الاستمارة بعد المطابقة (أيام)" value={days} onChange={setDays} error={errors.istimara_retention_days} ltr inputMode="numeric" />
    </GroupCard>
  );
}
