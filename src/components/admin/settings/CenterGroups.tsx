"use client";

import { useState } from "react";
import type { SettingsData } from "@/lib/db/admin/settings";
import { formatRiyadhDay } from "@/lib/domain/working-hours";
import { EmptyState } from "../kit/EmptyState";
import { Field, FormRow } from "../kit/Field";
import { GroupCard, type BuildResult, type FieldErrors } from "./GroupCard";
import { HoursEditor, hoursDraft, hoursValue, readNumber, TextInput, type HoursDraft } from "./fields";

type Props = { data: SettingsData };

/* ───────────── بيانات المركز ───────────── */

export function CenterForm({ data }: Props) {
  const c = data.values.center;
  const [f, setF] = useState({
    name_ar: c.name_ar,
    name_en: c.name_en,
    legal_name: c.legal_name,
    unified_number: c.unified_number,
    city: c.city,
    whatsapp: c.whatsapp,
    phone_e164: c.phone_e164,
    phone_display: c.phone_display,
    map_url: c.map_url,
    address: c.address ?? "",
    invoice_address: c.invoice_address ?? "",
    business_platform_id: c.business_platform_id ?? "",
    municipal_license: c.municipal_license ?? "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  const build = (): BuildResult => ({ values: { ...f } });
  return (
    <GroupCard
      group="center"
      title="بيانات المركز"
      description="تظهر في الموقع وفي الفاتورة. بيانات المنشأة الظاهرة ثلاثة: الاسم التجاري والرقم الوطني الموحد والموقع."
      updatedAt={data.updatedAt.center ?? null}
      saveLabel="احفظ بيانات المركز"
      confirmTitle="حفظ بيانات المركز"
      confirmDetails={() => ["تتغير بيانات المركز في الموقع (الاسم، والتواصل، والخريطة) وفي الفواتير الجديدة", "الفواتير الصادرة قبل اليوم تبقى كما صدرت"]}
      build={build}
      onErrors={setErrors}
    >
      <FormRow cols={2}>
        <TextInput label="الاسم بالعربي" value={f.name_ar} onChange={set("name_ar")} error={errors.name_ar} maxLength={60} />
        <TextInput label="الاسم بالإنجليزي" value={f.name_en} onChange={set("name_en")} error={errors.name_en} maxLength={60} ltr />
      </FormRow>
      <TextInput label="الاسم التجاري الكامل" value={f.legal_name} onChange={set("legal_name")} error={errors.legal_name} maxLength={120} />
      <FormRow cols={2}>
        <TextInput label="الرقم الوطني الموحد" value={f.unified_number} onChange={set("unified_number")} error={errors.unified_number} ltr inputMode="numeric" maxLength={10} />
        <TextInput label="المدينة" value={f.city} onChange={set("city")} error={errors.city} maxLength={40} />
      </FormRow>
      <FormRow cols={3}>
        <TextInput label="واتساب" value={f.whatsapp} onChange={set("whatsapp")} error={errors.whatsapp} ltr inputMode="tel" hint="مع مفتاح الدولة بلا +" />
        <TextInput label="الجوال بصيغة دولية" value={f.phone_e164} onChange={set("phone_e164")} error={errors.phone_e164} ltr inputMode="tel" />
        <TextInput label="الجوال كما يُعرض" value={f.phone_display} onChange={set("phone_display")} error={errors.phone_display} ltr inputMode="tel" maxLength={30} />
      </FormRow>
      <TextInput label="رابط الموقع على الخريطة" value={f.map_url} onChange={set("map_url")} error={errors.map_url} ltr inputMode="url" />
      <TextInput label="عنوان المركز" optional value={f.address} onChange={set("address")} error={errors.address} maxLength={200} hint="فارغ حتى تكتبه" />
      <TextInput label="عنوان المركز للفاتورة" optional value={f.invoice_address} onChange={set("invoice_address")} error={errors.invoice_address} maxLength={200} hint="فارغ حتى تعبّيه: بدونه لا تُصدر فاتورة بعنوان" />
      <FormRow cols={2}>
        <TextInput label="معرّف منصة الأعمال" optional value={f.business_platform_id} onChange={set("business_platform_id")} error={errors.business_platform_id} ltr maxLength={60} />
        <TextInput label="رخصة البلدية" optional value={f.municipal_license} onChange={set("municipal_license")} error={errors.municipal_license} ltr maxLength={60} />
      </FormRow>
    </GroupCard>
  );
}

/* ───────────── الدوام والعطل ───────────── */

export function HoursForm({ data }: Props) {
  const [hours, setHours] = useState<HoursDraft>(() => hoursDraft(data.values.hours));
  const [holidays, setHolidays] = useState(() => data.values.holidays.map((h) => ({ ...h })));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [newDate, setNewDate] = useState("");
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  function addHoliday() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return setAddError("اختر تاريخ العطلة");
    if (newName.trim() === "") return setAddError("اكتب اسم العطلة");
    if (holidays.some((h) => h.date === newDate)) return setAddError("هذا التاريخ مضاف");
    setHolidays((p) => [...p, { date: newDate, name: newName.trim() }].sort((a, b) => (a.date < b.date ? -1 : 1)));
    setNewDate("");
    setNewName("");
    setAddError(null);
  }

  return (
    <GroupCard
      group="hours"
      title="الدوام والعطل"
      description="الدوام يحكم المواعيد المتاحة في الحجز، وحساب مهلة الرد والدفع، وعبارة «مفتوح الآن» في الموقع."
      updatedAt={data.updatedAt.hours ?? data.updatedAt.holidays ?? null}
      saveLabel="احفظ الدوام والعطل"
      confirmTitle="حفظ الدوام والعطل"
      confirmDetails={() => [
        `إجازة أسبوعية: ${hours.closed.length === 0 ? "بلا" : `${hours.closed.length} يوم`}، وفترات الدوام: ${hours.periods.length}`,
        `العطل المسجلة: ${holidays.length}`,
        "المواعيد المتاحة وعبارة «مفتوح الآن» في الموقع تتحدث مباشرة",
        "الحجوزات القائمة ما تتغير، لكن مواعيد جديدة لا تُقبل في الإجازات",
      ]}
      build={() => ({ values: { hours: hoursValue(hours), holidays } })}
      onErrors={setErrors}
    >
      <HoursEditor idPrefix="hours" legend="دوام المركز" draft={hours} onChange={setHours} errors={errors} errorPrefix="hours" />
      <fieldset className="adm-set-fieldset">
        <legend>العطل بتواريخها</legend>
        {holidays.length === 0 ? (
          <EmptyState compact icon="calendar" title="ما سجلت عطلاً" heading={3}>
            أضف عطلة بتاريخها واسمها، ويقفل الموقع الحجز في ذلك اليوم.
          </EmptyState>
        ) : (
          <ul className="adm-set-list" aria-label="العطل">
            {holidays.map((h, i) => (
              <li key={h.date} className="adm-set-row">
                <span className="adm-set-row-main">
                  <strong>{h.name}</strong>
                  <span className="hint">{formatRiyadhDay(h.date)} · {h.date}</span>
                </span>
                {errors[`holidays.${i}.date`] ? <span className="form-error">{errors[`holidays.${i}.date`]}</span> : null}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHolidays((p) => p.filter((x) => x.date !== h.date))} aria-label={`احذف عطلة ${h.name}`}>
                  احذف
                </button>
              </li>
            ))}
          </ul>
        )}
        <FormRow cols={3}>
          <Field label="التاريخ">{(p) => <input {...p} className="input" type="date" dir="ltr" value={newDate} onChange={(e) => setNewDate(e.target.value)} />}</Field>
          <TextInput label="اسم العطلة" value={newName} onChange={setNewName} maxLength={60} />
          <div className="adm-set-add">
            <button type="button" className="btn btn-secondary btn-sm" onClick={addHoliday}>
              أضف العطلة
            </button>
          </div>
        </FormRow>
        {addError ? <p className="form-error">{addError}</p> : null}
      </fieldset>
    </GroupCard>
  );
}

/* ───────────── المواسم ───────────── */

interface SeasonDraft {
  id: number;
  from: string;
  to: string;
  note: string;
  extra: Record<string, string>;
  paused: string[];
  hours: HoursDraft | null;
}

export function SeasonsForm({ data }: Props) {
  const [seq, setSeq] = useState(data.values.seasons.length);
  const [seasons, setSeasons] = useState<SeasonDraft[]>(() =>
    data.values.seasons.map((s, i) => ({
      id: i,
      from: s.from,
      to: s.to,
      note: s.note ?? "",
      extra: Object.fromEntries(Object.entries(s.extra_days ?? {}).map(([k, v]) => [k, String(v)])),
      paused: [...(s.paused_cities ?? [])],
      hours: s.hours ? hoursDraft(s.hours) : null,
    })),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const patch = (i: number, p: Partial<SeasonDraft>) => setSeasons((all) => all.map((s, k) => (k === i ? { ...s, ...p } : s)));

  function build(): BuildResult {
    const bad: FieldErrors = {};
    const list = seasons.map((s, i) => {
      const extra: Record<string, number> = {};
      for (const z of data.feeZones) {
        const n = readNumber(s.extra[z.id] ?? "", `seasons.${i}.extra_days.${z.id}`, bad);
        if (n !== null) extra[z.id] = n;
      }
      return { from: s.from, to: s.to, extra_days: extra, paused_cities: s.paused, note: s.note, hours: s.hours ? hoursValue(s.hours) : null };
    });
    return Object.keys(bad).length > 0 ? { errors: bad } : { values: { seasons: list } };
  }

  return (
    <GroupCard
      group="seasons"
      title="المواسم"
      description="موسم بتاريخين: أيام تُضاف لشحن كل منطقة، وإيقاف مدن، وسطر تنبيه للعميل، ودوام مختلف. بلا مواسم تبقى القواعد العادية."
      updatedAt={data.updatedAt.seasons ?? null}
      saveLabel="احفظ المواسم"
      confirmTitle="حفظ المواسم"
      confirmDetails={() => [
        `المواسم المسجلة: ${seasons.length}`,
        "وعد التوصيل والمدن الموقوفة وسطر التنبيه يتغيّرون للطلبات الجديدة في الفترات المحددة",
        "الطلبات المدفوعة ما يتغير وعدها",
      ]}
      build={build}
      onErrors={setErrors}
    >
      {seasons.length === 0 ? (
        <EmptyState compact icon="calendar" title="ما فيه مواسم" heading={3}>
          أضف موسماً (رمضان أو الإجازات مثلاً) إذا بتغيّر وعد الشحن أو توقف مدناً أو تغيّر الدوام فيه.
        </EmptyState>
      ) : null}
      {seasons.map((s, i) => (
        <fieldset key={s.id} className="adm-set-fieldset adm-set-season">
          <legend>موسم {i + 1}</legend>
          <FormRow cols={2}>
            <Field label="من" error={errors[`seasons.${i}.from`]}>{(p) => <input {...p} className="input" type="date" dir="ltr" value={s.from} onChange={(e) => patch(i, { from: e.target.value })} />}</Field>
            <Field label="إلى" error={errors[`seasons.${i}.to`]}>{(p) => <input {...p} className="input" type="date" dir="ltr" value={s.to} onChange={(e) => patch(i, { to: e.target.value })} />}</Field>
          </FormRow>
          <TextInput label="سطر تنبيه للعميل" optional value={s.note} onChange={(v) => patch(i, { note: v })} maxLength={120} error={errors[`seasons.${i}.note`]} hint="يظهر عند الدفع والتتبع في هذي الفترة" />
          {data.feeZones.length > 0 ? (
            <div>
              <p className="label">أيام تُضاف لشحن كل منطقة</p>
              <FormRow cols={3}>
                {data.feeZones.map((z) => (
                  <TextInput key={z.id} label={z.name} value={s.extra[z.id] ?? ""} onChange={(v) => patch(i, { extra: { ...s.extra, [z.id]: v } })} ltr inputMode="numeric" placeholder="0" error={errors[`seasons.${i}.extra_days.${z.id}`]} />
                ))}
              </FormRow>
            </div>
          ) : null}
          <details className="adm-set-details">
            <summary>
              مدن موقوفة في هذا الموسم{s.paused.length > 0 ? ` (${s.paused.length})` : ""}
            </summary>
            <div className="adm-set-citygrid">
              {data.cities.map((c) => (
                <label key={c.id} className="adm-check">
                  <input type="checkbox" checked={s.paused.includes(c.id)} onChange={() => patch(i, { paused: s.paused.includes(c.id) ? s.paused.filter((x) => x !== c.id) : [...s.paused, c.id] })} />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          </details>
          <label className="adm-check">
            <input type="checkbox" checked={s.hours !== null} onChange={(e) => patch(i, { hours: e.target.checked ? hoursDraft(data.values.hours) : null })} />
            <span>دوام مختلف في هذا الموسم</span>
          </label>
          {s.hours ? <HoursEditor idPrefix={`season-${s.id}`} legend="دوام الموسم" draft={s.hours} onChange={(h) => patch(i, { hours: h })} errors={errors} errorPrefix={`seasons.${i}.hours`} /> : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSeasons((all) => all.filter((_, k) => k !== i))} aria-label={`احذف الموسم ${i + 1}`}>
            احذف الموسم
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => {
          setSeasons((all) => [...all, { id: seq, from: "", to: "", note: "", extra: {}, paused: [], hours: null }]);
          setSeq((n) => n + 1);
        }}
      >
        أضف موسماً
      </button>
    </GroupCard>
  );
}
