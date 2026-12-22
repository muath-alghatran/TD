"use client";

import { useState } from "react";
import {
  deleteCarrierPickupAction,
  saveCarrierAction,
  saveCarrierPickupAction,
  saveCityAction,
  saveCityLaneAction,
  saveOriginAction,
  saveSupplierAction,
  setCityActiveAction,
} from "@/lib/actions/admin/shipping";
import { readCard, type CitiesPageData, type CityView } from "@/lib/db/admin/shipping";
import type { CarriersRow } from "@/lib/db/types";
import { halalasToInput, parseSarInput } from "@/lib/validation/admin/prices";
import { CARRIER_CARD_FIELDS } from "@/lib/validation/admin/shipping";
import { Chip } from "../kit/Chip";
import { useConfirm } from "../kit/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { Dialog } from "../kit/Dialog";
import { EmptyState } from "../kit/EmptyState";
import { Field, FormRow } from "../kit/Field";
import { Tabs } from "../kit/Tabs";
import { CARRIER_KIND_LABELS, DELIVERY_METHOD_LABELS, HANDOVER_LABELS, sar } from "./labels";
import { useRun } from "./use-run";

/**
 * المدن والناقلون (الملحق ب 6.6): المدن الـ11 المبذورة وإضافة مدينة، ومنطقة الرسوم ورموز الناقلين وطريقة
 * التسليم لكل مصدر وأيام الشحن لكل مصدر، والتفعيل (يرفض بلا منطقة رسوم ورمز ناقل وموعد استلام). الناقلون
 * فارغون في البداية: بطاقة كل ناقل ومواعيد استلامه من كل مصدر بطريقة التسليم. المصادر والموردون. الرسوم
 * والمدن بصلاحية الرسوم، والناقلون والموردون للقائد وحده (RLS).
 */
export function CitiesPanel({ data, isLeader }: { data: CitiesPageData; isLeader: boolean }) {
  return (
    <Tabs
      label="أقسام المدن والناقلين"
      items={[
        { key: "cities", label: "المدن", count: data.cities.length, content: <CitiesTab data={data} /> },
        { key: "carriers", label: "الناقلون", count: data.carriers.length, content: <CarriersTab data={data} isLeader={isLeader} /> },
        { key: "origins", label: "المصادر والموردون", content: <OriginsTab data={data} isLeader={isLeader} /> },
      ]}
    />
  );
}

/* ───────────── المدن ───────────── */

function CitiesTab({ data }: { data: CitiesPageData }) {
  const [editing, setEditing] = useState<CityView | "new" | null>(null);
  const { run, pending } = useRun();
  const { confirm, dialog } = useConfirm();

  async function toggle(city: CityView) {
    const turnOn = !city.active;
    const ok = await confirm({
      title: turnOn ? `فعّل التوصيل إلى ${city.name_ar}؟` : `أوقف التوصيل إلى ${city.name_ar}؟`,
      details: turnOn
        ? ["العميل يقدر يختار هذي المدينة في السلة ويرى رسومها ووعدها.", "ما يتفعل إلا بمنطقة رسوم ورمز ناقل وموعد استلام."]
        : ["العميل ما يقدر يطلب توصيلاً لهذي المدينة.", "الطلبات القائمة ما تتأثر."],
      confirmLabel: turnOn ? "فعّل المدينة" : "أوقف المدينة",
    });
    if (ok) run(() => setCityActiveAction({ city_id: city.id, active: turnOn }), turnOn ? "فعّلنا المدينة" : "أوقفنا المدينة");
  }

  const columns: DataTableColumn<CityView>[] = [
    { key: "name", header: "المدينة", card: "title", sortValue: (c) => c.name_ar, cell: (c) => <span>{c.name_ar}<span className="adm-cell-sub">{c.region ?? ""}</span></span> },
    { key: "zone", header: "منطقة الرسوم", card: "meta", cell: (c) => data.zones.find((z) => z.id === c.fee_zone_id)?.name ?? "—" },
    {
      key: "codes",
      header: "رموز الناقلين",
      card: "meta",
      cell: (c) => {
        const pairs = Object.entries(c.carrier_codes ?? {}).filter(([, v]) => v);
        return pairs.length ? pairs.map(([k, v]) => `${data.carriers.find((x) => x.id === k)?.name ?? k}: ${v}`).join("، ") : "—";
      },
    },
    {
      key: "days",
      header: "أيام الشحن",
      card: "meta",
      cell: (c) =>
        c.lanes.length
          ? c.lanes
              .map((l) => `${data.origins.find((o) => o.id === l.origin_id)?.name ?? l.origin_id}: ${l.ship_days_min ?? "؟"}–${l.ship_days_max ?? "؟"}`)
              .join(" · ")
          : "—",
    },
    {
      key: "state",
      header: "الحالة",
      card: "badge",
      cell: (c) => (c.active ? <Chip tone="ok">مفعّلة</Chip> : <Chip tone="wait">{c.missing.length ? `ناقص: ${c.missing.join("، ")}` : "جاهزة للتفعيل"}</Chip>),
    },
    {
      key: "act",
      header: "إجراءات",
      hideHeader: true,
      card: "action",
      cell: (c) => (
        <span className="adm-sh-rowbtns">
          <button type="button" className="btn btn-ghost" onClick={() => setEditing(c)} aria-label={`عدّل ${c.name_ar}`}>عدّل</button>
          <button type="button" className="btn btn-secondary" onClick={() => toggle(c)} disabled={pending || (!c.active && c.missing.length > 0)}>
            {c.active ? "أوقف" : "فعّل"}
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="adm-sh-toolbar">
        <button type="button" className="btn btn-secondary" onClick={() => setEditing("new")}>أضف مدينة</button>
      </div>
      <DataTable<CityView>
        id="cities"
        caption="مدن التوصيل"
        rows={data.cities}
        rowKey={(c) => c.id}
        columns={columns}
        search={{ label: "ابحث في المدن", placeholder: "اسم المدينة", match: (c, q) => `${c.name_ar} ${c.name_en ?? ""}`.toLowerCase().includes(q) }}
        empty={<EmptyState icon="truck" title="ما فيه مدن">أضف أول مدينة: اسمها ومنطقة رسومها ثم رمز الناقل.</EmptyState>}
      />
      {editing ? <CityDialog data={data} city={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
      {dialog}
    </>
  );
}

function CityDialog({ data, city, onClose }: { data: CitiesPageData; city: CityView | null; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const [id, setId] = useState(city?.id ?? "");
  const [nameAr, setNameAr] = useState(city?.name_ar ?? "");
  const [nameEn, setNameEn] = useState(city?.name_en ?? "");
  const [region, setRegion] = useState(city?.region ?? "");
  const [zone, setZone] = useState(city?.fee_zone_id ?? "");
  const [remote, setRemote] = useState(city?.is_remote ?? false);
  const [codes, setCodes] = useState<Record<string, string>>(city?.carrier_codes ?? {});
  const [methods, setMethods] = useState<Record<string, string>>(city?.delivery_method ?? {});
  const [days, setDays] = useState<Record<string, { min: string; max: string }>>(
    Object.fromEntries(data.origins.map((o) => {
      const lane = city?.lanes.find((l) => l.origin_id === o.id);
      return [o.id, { min: lane?.ship_days_min?.toString() ?? "", max: lane?.ship_days_max?.toString() ?? "" }];
    })),
  );
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[^0-9]/g, "")));

  function submit() {
    const cleanCodes = Object.fromEntries(Object.entries(codes).filter(([, v]) => v.trim()));
    const cleanMethods = Object.fromEntries(Object.entries(methods).filter(([, v]) => v));
    run(
      async () => {
        const saved = await saveCityAction({
          id, name_ar: nameAr, name_en: nameEn || null, region: region || null, is_remote: remote, fee_zone_id: zone || null,
          carrier_codes: cleanCodes, delivery_method: cleanMethods,
        });
        if (!saved.ok) return saved;
        for (const o of data.origins) {
          const d = days[o.id];
          if (!d || (d.min === "" && d.max === "")) continue;
          const lane = await saveCityLaneAction({ city_id: id, origin_id: o.id, ship_days_min: num(d.min), ship_days_max: num(d.max) });
          if (!lane.ok) return lane;
        }
        return saved;
      },
      "حفظنا المدينة",
      onClose,
    );
  }

  return (
    <Dialog open onClose={onClose} labelledBy="city-t">
      <h2 id="city-t" className="adm-sh-h2">{city ? `عدّل ${city.name_ar}` : "مدينة جديدة"}</h2>
      <FormRow cols={2}>
        <Field label="الاسم بالعربي" required>{(p) => <input {...p} className="input" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />}</Field>
        <Field label="الاسم بالإنجليزي" optional>{(p) => <input {...p} className="input ltr-input" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />}</Field>
      </FormRow>
      <FormRow cols={3}>
        <Field label="رمز المدينة" required hint="حروف لاتينية صغيرة، مثل jazan">
          {(p) => <input {...p} className="input ltr-input" value={id} onChange={(e) => setId(e.target.value)} disabled={!!city} />}
        </Field>
        <Field label="المنطقة" optional>{(p) => <input {...p} className="input" value={region} onChange={(e) => setRegion(e.target.value)} />}</Field>
        <Field label="منطقة الرسوم">
          {(p) => (
            <select {...p} className="input" value={zone} onChange={(e) => setZone(e.target.value)}>
              <option value="">بلا منطقة</option>
              {data.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
          )}
        </Field>
      </FormRow>
      <label className="adm-check"><input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} /> مدينة نائية</label>

      <fieldset className="adm-sh-fieldset">
        <legend>رمز المدينة عند كل ناقل</legend>
        {data.carriers.length === 0 ? <p className="adm-cell-sub">أضف ناقلاً أول من تبويب «الناقلون».</p> : null}
        {data.carriers.map((c) => (
          <Field key={c.id} label={c.name}>
            {(p) => <input {...p} className="input ltr-input" value={codes[c.id] ?? ""} onChange={(e) => setCodes({ ...codes, [c.id]: e.target.value })} />}
          </Field>
        ))}
      </fieldset>
      <fieldset className="adm-sh-fieldset">
        <legend>طريقة التسليم وأيام الشحن لكل مصدر</legend>
        {data.origins.map((o) => (
          <FormRow key={o.id} cols={3}>
            <Field label={`طريقة التسليم من ${o.name}`}>
              {(p) => (
                <select {...p} className="input" value={methods[o.id] ?? ""} onChange={(e) => setMethods({ ...methods, [o.id]: e.target.value })}>
                  <option value="">غير محددة</option>
                  {Object.entries(DELIVERY_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              )}
            </Field>
            <Field label="أيام الشحن: الأقل">{(p) => <input {...p} className="input ltr-input" inputMode="numeric" value={days[o.id]?.min ?? ""} onChange={(e) => setDays({ ...days, [o.id]: { min: e.target.value, max: days[o.id]?.max ?? "" } })} />}</Field>
            <Field label="الأكثر">{(p) => <input {...p} className="input ltr-input" inputMode="numeric" value={days[o.id]?.max ?? ""} onChange={(e) => setDays({ ...days, [o.id]: { min: days[o.id]?.min ?? "", max: e.target.value } })} />}</Field>
          </FormRow>
        ))}
      </fieldset>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="adm-confirm-actions">
        <button type="button" className="btn btn-primary" onClick={submit} disabled={pending}>احفظ المدينة</button>
        <button type="button" className="btn btn-secondary" onClick={onClose}>إلغاء</button>
      </div>
    </Dialog>
  );
}

/* ───────────── الناقلون ───────────── */

function CarriersTab({ data, isLeader }: { data: CitiesPageData; isLeader: boolean }) {
  const [editing, setEditing] = useState<CarriersRow | "new" | null>(null);
  return (
    <>
      {isLeader ? (
        <div className="adm-sh-toolbar">
          <button type="button" className="btn btn-secondary" onClick={() => setEditing("new")}>أضف ناقلاً</button>
        </div>
      ) : (
        <p className="adm-cell-sub">الناقلون وبطاقاتهم يعدّلها القائد.</p>
      )}
      {data.carriers.length === 0 ? (
        <EmptyState icon="truck" title="ما فيه ناقلون بعد">
          ما نخترع ناقلين: أضف الناقل الفعلي من عقدك، وعبّ بطاقته (حد المسؤولية، ومهلتا المطالبة، والمحاولات…) ثم موعد استلامه من كل مصدر.
        </EmptyState>
      ) : (
        <ul className="adm-sh-attn" aria-label="الناقلون">
          {data.carriers.map((c) => {
            const card = readCard(c.card);
            const mine = data.pickups.filter((p) => p.carrier_id === c.id);
            return (
              <li key={c.id} className="card adm-sh-attn-item">
                <div className="adm-sh-attn-top">
                  <strong>{c.name}</strong>
                  <Chip tone="neutral">{CARRIER_KIND_LABELS[c.kind]}</Chip>
                  <Chip tone={c.active ? "ok" : "wait"}>{c.active ? "فعّال" : "موقوف"}</Chip>
                </div>
                <dl className="adm-dl">
                  {CARRIER_CARD_FIELDS.map((f) => {
                    const v = card[f.key];
                    return (
                      <div key={f.key} className="adm-dl-row">
                        <dt>{f.label}</dt>
                        <dd className="num">
                          {v == null ? "غير معبّأة" : f.kind === "money" ? sar(v as number) : f.kind === "flag" ? (v ? "نعم" : "لا") : `${v} ${f.unit}`}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                <PickupsEditor carrier={c} origins={data.origins} pickups={mine} isLeader={isLeader} />
                {isLeader ? (
                  <button type="button" className="btn btn-secondary" onClick={() => setEditing(c)}>عدّل البطاقة</button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {editing ? <CarrierDialog carrier={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function PickupsEditor({
  carrier,
  origins,
  pickups,
  isLeader,
}: {
  carrier: CarriersRow;
  origins: CitiesPageData["origins"];
  pickups: CitiesPageData["pickups"];
  isLeader: boolean;
}) {
  const { run, pending, error } = useRun();
  const [origin, setOrigin] = useState(origins[0]?.id ?? "");
  const [time, setTime] = useState("");
  const [handover, setHandover] = useState<"pickup" | "dropoff">("pickup");
  return (
    <div className="adm-sh-pickups">
      <h3 className="adm-sh-h3">مواعيد الاستلام</h3>
      {pickups.length === 0 ? <p className="adm-cell-sub">ما فيه موعد استلام: المدينة ما تتفعّل بلا موعد لناقلها.</p> : null}
      <ul>
        {pickups.map((p) => (
          <li key={p.origin_id}>
            {origins.find((o) => o.id === p.origin_id)?.name ?? p.origin_id} · <span className="num" dir="ltr">{p.pickup_time.slice(0, 5)}</span> · {HANDOVER_LABELS[p.handover]}
            {isLeader ? (
              <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => run(() => deleteCarrierPickupAction({ carrier_id: carrier.id, origin_id: p.origin_id }), "حذفنا الموعد")}>
                احذف
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {isLeader ? (
        <FormRow cols={4}>
          <Field label="المصدر">
            {(p) => <select {...p} className="input" value={origin} onChange={(e) => setOrigin(e.target.value)}>{origins.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}
          </Field>
          <Field label="وقت الاستلام" hint="مثل 16:30">
            {(p) => <input {...p} className="input ltr-input" value={time} onChange={(e) => setTime(e.target.value)} placeholder="16:30" />}
          </Field>
          <Field label="طريقة التسليم">
            {(p) => (
              <select {...p} className="input" value={handover} onChange={(e) => setHandover(e.target.value as "pickup" | "dropoff")}>
                <option value="pickup">{HANDOVER_LABELS.pickup}</option>
                <option value="dropoff">{HANDOVER_LABELS.dropoff}</option>
              </select>
            )}
          </Field>
          <div className="adm-sh-inline-btn">
            <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => run(() => saveCarrierPickupAction({ carrier_id: carrier.id, origin_id: origin, pickup_time: time, handover }), "حفظنا الموعد")}>
              احفظ الموعد
            </button>
          </div>
        </FormRow>
      ) : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}

function CarrierDialog({ carrier, onClose }: { carrier: CarriersRow | null; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const initial = readCard(carrier?.card);
  const [id, setId] = useState(carrier?.id ?? "");
  const [name, setName] = useState(carrier?.name ?? "");
  const [kind, setKind] = useState<CarriersRow["kind"]>(carrier?.kind ?? "direct");
  const [active, setActive] = useState(carrier?.active ?? false);
  const [divisor, setDivisor] = useState(carrier?.volumetric_divisor?.toString() ?? "");
  const [template, setTemplate] = useState(carrier?.tracking_url_template ?? "");
  const [fields, setFields] = useState<Record<string, string>>(
    Object.fromEntries(
      CARRIER_CARD_FIELDS.map((f) => {
        const v = initial[f.key];
        return [f.key, v == null ? "" : f.kind === "money" ? halalasToInput(v as number) : f.kind === "flag" ? (v ? "1" : "0") : String(v)];
      }),
    ),
  );

  function submit() {
    const card: Record<string, number | boolean | null> = {};
    for (const f of CARRIER_CARD_FIELDS) {
      const raw = (fields[f.key] ?? "").trim();
      if (raw === "") continue;
      if (f.kind === "flag") card[f.key] = raw === "1";
      else if (f.kind === "money") {
        const p = parseSarInput(raw);
        if (!p.ok || p.halalas == null) return;
        card[f.key] = p.halalas;
      } else card[f.key] = Number(raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
    }
    run(
      () => saveCarrierAction({ id, name, kind, active, volumetric_divisor: divisor.trim() ? Number(divisor) : null, tracking_url_template: template.trim() || null, card }),
      "حفظنا الناقل",
      onClose,
    );
  }

  return (
    <Dialog open onClose={onClose} labelledBy="car-t">
      <h2 id="car-t" className="adm-sh-h2">{carrier ? `بطاقة ${carrier.name}` : "ناقل جديد"}</h2>
      <FormRow cols={3}>
        <Field label="الاسم" required>{(p) => <input {...p} className="input" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="الرمز" required hint="لاتيني صغير">{(p) => <input {...p} className="input ltr-input" value={id} onChange={(e) => setId(e.target.value)} disabled={!!carrier} />}</Field>
        <Field label="النوع">
          {(p) => <select {...p} className="input" value={kind} onChange={(e) => setKind(e.target.value as CarriersRow["kind"])}>{Object.entries(CARRIER_KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        </Field>
      </FormRow>
      <FormRow cols={2}>
        <Field label="قالب رابط التتبع" optional hint="مثل https://…/{tracking}">{(p) => <input {...p} className="input ltr-input" value={template} onChange={(e) => setTemplate(e.target.value)} />}</Field>
        <Field label="قاسم الوزن الحجمي" optional>{(p) => <input {...p} className="input ltr-input" inputMode="numeric" value={divisor} onChange={(e) => setDivisor(e.target.value)} />}</Field>
      </FormRow>
      <fieldset className="adm-sh-fieldset">
        <legend>بطاقة الناقل من عقده (فارغة حتى تعبّيها)</legend>
        <FormRow cols={3}>
          {CARRIER_CARD_FIELDS.map((f) => (
            <Field key={f.key} label={f.unit ? `${f.label} (${f.unit})` : f.label} optional>
              {(p) =>
                f.kind === "flag" ? (
                  <select {...p} className="input" value={fields[f.key]} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })}>
                    <option value="">غير معبّأة</option>
                    <option value="1">نعم</option>
                    <option value="0">لا</option>
                  </select>
                ) : (
                  <input {...p} className="input ltr-input" inputMode="decimal" value={fields[f.key]} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
                )
              }
            </Field>
          ))}
        </FormRow>
      </fieldset>
      <label className="adm-check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> ناقل فعّال</label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="adm-confirm-actions">
        <button type="button" className="btn btn-primary" onClick={submit} disabled={pending}>احفظ الناقل</button>
        <button type="button" className="btn btn-secondary" onClick={onClose}>إلغاء</button>
      </div>
    </Dialog>
  );
}

/* ───────────── المصادر والموردون ───────────── */

function OriginsTab({ data, isLeader }: { data: CitiesPageData; isLeader: boolean }) {
  return (
    <div className="adm-sh-origins">
      <h2 className="adm-sh-h2">المصادر</h2>
      <ul className="adm-sh-attn">
        {data.origins.map((o) => <OriginRow key={o.id} origin={o} />)}
      </ul>
      <h2 className="adm-sh-h2">الموردون</h2>
      {data.suppliers.length === 0 ? <p className="adm-cell-sub">ما فيه موردون بعد.</p> : null}
      <ul className="adm-sh-attn">
        {data.suppliers.map((s) => <SupplierRow key={s.code} supplier={s} isLeader={isLeader} />)}
      </ul>
      {isLeader ? <SupplierRow supplier={null} isLeader /> : <p className="adm-cell-sub">الموردون يضيفهم القائد.</p>}
    </div>
  );
}

function OriginRow({ origin }: { origin: CitiesPageData["origins"][number] }) {
  const { run, pending, error } = useRun();
  const [name, setName] = useState(origin.name);
  const [phone, setPhone] = useState(origin.phone ?? "");
  const [short, setShort] = useState(origin.short_address ?? "");
  return (
    <li className="card adm-sh-attn-item">
      <FormRow cols={3}>
        <Field label="اسم المصدر">{(p) => <input {...p} className="input" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="الجوال" optional>{(p) => <input {...p} className="input ltr-input" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
        <Field label="العنوان المختصر" optional hint="4 حروف كبيرة و4 أرقام">{(p) => <input {...p} className="input ltr-input" value={short} onChange={(e) => setShort(e.target.value.toUpperCase())} />}</Field>
      </FormRow>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => run(() => saveOriginAction({ id: origin.id, name, phone: phone || null, short_address: short || null }), "حفظنا المصدر")}>
        احفظ المصدر
      </button>
    </li>
  );
}

function SupplierRow({ supplier, isLeader }: { supplier: CitiesPageData["suppliers"][number] | null; isLeader: boolean }) {
  const { run, pending, error } = useRun();
  const [code, setCode] = useState(supplier?.code ?? "");
  const [name, setName] = useState(supplier?.name ?? "");
  const [ret, setRet] = useState(supplier?.return_terms ?? "");
  const [war, setWar] = useState(supplier?.warranty_terms ?? "");
  return (
    <li className="card adm-sh-attn-item">
      <FormRow cols={2}>
        <Field label="رمز المورد" required>{(p) => <input {...p} className="input ltr-input" value={code} onChange={(e) => setCode(e.target.value)} disabled={!!supplier || !isLeader} />}</Field>
        <Field label="الاسم" required>{(p) => <input {...p} className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={!isLeader} />}</Field>
      </FormRow>
      <FormRow cols={2}>
        <Field label="شروط الإرجاع" optional>{(p) => <textarea {...p} className="textarea" rows={2} value={ret} maxLength={500} onChange={(e) => setRet(e.target.value)} disabled={!isLeader} />}</Field>
        <Field label="شروط الضمان" optional>{(p) => <textarea {...p} className="textarea" rows={2} value={war} maxLength={500} onChange={(e) => setWar(e.target.value)} disabled={!isLeader} />}</Field>
      </FormRow>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {isLeader ? (
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => run(() => saveSupplierAction({ code, name, return_terms: ret || null, warranty_terms: war || null }), "حفظنا المورد")}>
          {supplier ? "احفظ المورد" : "أضف المورد"}
        </button>
      ) : null}
    </li>
  );
}
