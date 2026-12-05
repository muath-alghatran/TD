"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLoginGate } from "@/components/auth/LoginDialog";
import { RequestSent } from "@/components/requests/RequestSent";
import { EMPTY_VEHICLE, VehicleField, initialVehicleDraft, rememberVehicle, resolveVehicle, type VehicleDraft } from "@/components/requests/VehicleField";
import { ActionBar } from "@/components/shell/ActionBar";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { VehicleDiagramLevel1 } from "@/components/vehicle/VehicleDiagramLevel1";
import { VehicleDiagramLevel2 } from "@/components/vehicle/VehicleDiagramLevel2";
import { CENTER } from "@/lib/center-info";
import { CITIES } from "@/lib/city-catalog";
import type { GradeKey, GradeRow } from "@/lib/data/grades";
import { OUT_OF_SCOPE_MESSAGE, type PartCategoryRow, type PartTypeRow } from "@/lib/data/parts";
import type { VehicleRow } from "@/lib/data/vehicles";
import { WARRANTY_PENDING_LINE, warrantyMonthsFor, type WarrantyRuleRow } from "@/lib/data/warranty";
import { logDemandGap } from "@/lib/demand-gap";
import { ELECTRICAL_ZONES, catalogGroupsInZone } from "@/lib/diagram-zones";
import { createRequest } from "@/lib/demo/requests";
import type { RequestRow } from "@/lib/demo/types";
import { dayRangeWord, monthsWord, typesWord } from "@/lib/format";
import { useGaragedVehicles, useHydrated } from "@/lib/local-store";
import { offerPromise } from "@/lib/part-promise";
import { createSearchGapTracker } from "@/lib/part-search-gap";
import { buildScopeIndex, categoryLabel, searchInScope } from "@/lib/parts-scope";
import type { PromiseMode } from "@/lib/promise-engine";
import { buildPartNotFoundMessage, buildWhatsAppLink } from "@/lib/whatsapp-requests";

const CENTER_CITY = CITIES.find((c) => c.n === CENTER.city) ?? CITIES[0];
/** تلميح طريقة الاستلام: المدى بالأيام من بيانات التوريد، بلا اسم المدينة */
function pickupHint(daysMin: number, daysMax: number): string {
  return `نفس اليوم إذا القطعة متوفرة، أو خلال ${dayRangeWord(daysMin, daysMax)}، ونأكدها لك في رسالة التأكيد`;
}

const SENT_SAY = "خلال 12 ساعة كحد أقصى يوصلك على واتساب التأكيد والسعر والمبلغ، كامل أو عربون، ورابط الدفع.";

/**
 * قطع الكهرباء والمكيف (/parts): السيارة من كراجي أو القائمة، والبحث بأسماء السوق (ورسالة
 * خارج النطاق)، ومخطط السيارة بنقطتي الكهرباء والمكيف، والكتالوج الثابت من الخادم (children)،
 * وبطاقة القطعة بالجودتين وضمانها ووعد التوريد، ثم «أرسل الطلب» إلى المخزن بعد الدخول.
 * البطاقة المفتوحة ونقطة المخطط المختارة في الرابط (‎?part=‎ و‎?zone=‎).
 */
export function PartsExplorer({
  categories,
  types,
  grades,
  rules,
  vehicles,
  outOfScopeTerms,
  children,
}: {
  categories: PartCategoryRow[];
  types: PartTypeRow[];
  grades: GradeRow[];
  rules: WarrantyRuleRow[];
  vehicles: VehicleRow[];
  outOfScopeTerms: string[];
  children: ReactNode;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const garage = useGaragedVehicles();
  const { requireLogin, dialog } = useLoginGate();

  const partKey = params.get("part");
  const type = types.find((t) => t.key === partKey) ?? null;
  // نقطة المخطط المختارة: في الرابط، فتبقى بعد الرجوع من بطاقة قطعة
  const zone = ELECTRICAL_ZONES.find((z) => z.id === params.get("zone")) ?? null;

  // ‎?new=1‎ من كراجي: «أضف سيارة» — القائمة مفتوحة من أول
  const fresh = params.get("new") === "1";
  const [draft, setDraft] = useState<VehicleDraft | null>(fresh ? EMPTY_VEHICLE : null);
  const [editingVehicle, setEditingVehicle] = useState(fresh);
  const [sent, setSent] = useState<RequestRow | null>(null);

  const vehicleDraft = draft ?? (hydrated ? initialVehicleDraft(garage, params.get("vehicle") ?? undefined) : EMPTY_VEHICLE);
  const chosen = resolveVehicle(vehicleDraft, garage, vehicles);

  if (sent) {
    return (
      <div style={{ paddingTop: 20 }}>
        <RequestSent
          request={sent}
          say={SENT_SAY}
          anotherLabel="اطلب قطعة ثانية"
          onAnother={() => {
            setSent(null);
            router.push("/parts");
          }}
        />
      </div>
    );
  }

  const vehicleBar = (
    <section className="card parts-vehicle" aria-label="سيارتك">
      {chosen && !editingVehicle ? (
        <div className="parts-vehicle-row">
          <Icon name="car" size={22} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="parts-vehicle-label">{chosen.vehicle_label}</div>
            <div className="hint" style={{ marginTop: 0 }}>
              {chosen.vehicle_slug && vehicles.some((v) => v.slug === chosen.vehicle_slug)
                ? "التوافق مع سيارتك يتأكد في رسالة التأكيد"
                : "سيارتك مو ضمن أشهر السيارات عندنا؟ اطلب ونأكد لك التوفر خلال 12 ساعة"}
            </div>
          </div>
          <button type="button" className="chg" onClick={() => setEditingVehicle(true)}>
            تغيير
          </button>
        </div>
      ) : (
        hydrated && (
          <>
            <VehicleField
              vehicles={vehicles}
              garage={garage}
              draft={vehicleDraft}
              onChange={setDraft}
              legend="سيارتك"
              notListedNote="اطلب ونأكد لك التوفر خلال 12 ساعة"
            />
            {chosen && (
              <button type="button" className="btn btn-secondary" style={{ marginTop: 12 }} onClick={() => setEditingVehicle(false)}>
                <Icon name="check" size={18} />
                اعتمد هذي السيارة
              </button>
            )}
          </>
        )
      )}
    </section>
  );

  if (type) {
    return (
      <>
        <PartRequest
          key={type.key}
          type={type}
          categoryName={categoryLabel(categories, type.category_key)}
          grades={grades}
          rules={rules}
          vehicleBar={vehicleBar}
          ready={chosen !== null}
          onBack={() => router.push(zone ? `/parts?zone=${zone.id}` : "/parts", { scroll: false })}
          onSubmit={(input) =>
            requireLogin(async (user) => {
              if (!chosen) return;
              const vehicle = rememberVehicle(vehicleDraft, chosen, vehicles, garage);
              const row = await createRequest({
                kind: "part",
                customer_name: user.name,
                customer_phone: user.phone,
                ...vehicle,
                service_key: type.key,
                service_label: type.name,
                slot_date: null,
                slot_time: null,
                notes: input.notes,
                details: input.details,
                promise_days_min: input.daysMin,
                promise_days_max: input.daysMax,
              });
              setSent(row);
            })
          }
        />
        {dialog}
      </>
    );
  }

  return (
    <>
      {vehicleBar}
      <PartsSearch types={types} outOfScopeTerms={outOfScopeTerms} vehicleLabel={chosen?.vehicle_label ?? null} initialQuery={params.get("q") ?? ""} />
      <PartsDiagram
        categories={categories}
        types={types}
        zoneId={zone?.id ?? null}
        onSelectZone={(id) => {
          const next = new URLSearchParams(params.toString());
          next.set("zone", id);
          router.replace(`/parts?${next.toString()}`, { scroll: false });
        }}
      />
      {children}
    </>
  );
}

/**
 * مخطط السيارة (docs/brief-v1.2.md، المرحلة 3): نقطتا الكهرباء والمكيف، والضغط على نقطة يفتح
 * قطعها تحت الرسم. بعد الاختيار — وبعد الرجوع من بطاقة قطعة — تُمرَّر القائمة لتظهر.
 */
function PartsDiagram({
  categories,
  types,
  zoneId,
  onSelectZone,
}: {
  categories: PartCategoryRow[];
  types: PartTypeRow[];
  zoneId: string | null;
  onSelectZone: (zoneId: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const points = useMemo(
    () =>
      ELECTRICAL_ZONES.map((zone) => ({
        zone,
        groups: catalogGroupsInZone(zone.id, categories, types),
      })),
    [categories, types],
  );
  const selected = points.find((p) => p.zone.id === zoneId) ?? null;

  useEffect(() => {
    if (zoneId) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [zoneId]);

  return (
    <section className="parts-diagram" aria-labelledby="diagram-title">
      <h2 id="diagram-title" className="sec-title">
        مخطط السيارة
      </h2>
      <p className="hint" style={{ marginTop: 6 }}>
        اضغط على نقطة في السيارة وتطلع لك قطعها.
      </p>
      <VehicleDiagramLevel1
        points={points.map((p) => ({ zone: p.zone, types: p.groups.reduce((n, g) => n + g.types.length, 0) }))}
        selectedZone={zoneId}
        onSelectZone={onSelectZone}
      />
      {/* قارئ الشاشة: يُعلَن اسم النقطة وعدد أنواعها حين تُختار (القائمة نفسها تحته) */}
      <p className="sr-only" role="status">
        {selected ? `${selected.zone.name}: ${typesWord(selected.groups.reduce((n, g) => n + g.types.length, 0))}` : ""}
      </p>
      <div ref={listRef} className="zone-parts-slot">
        {selected && <VehicleDiagramLevel2 key={selected.zone.id} zone={selected.zone} groups={selected.groups} />}
      </div>
    </section>
  );
}

/** البحث بأسماء السوق: أفضل تطابق والقريب منه، ورسالة خارج النطاق، و«ما لقيتها؟ اسألنا» — والفاشل يُسجَّل */
function PartsSearch({
  types,
  outOfScopeTerms,
  vehicleLabel,
  initialQuery,
}: {
  types: PartTypeRow[];
  outOfScopeTerms: string[];
  vehicleLabel: string | null;
  initialQuery: string;
}) {
  const id = useId();
  const router = useRouter();
  const index = useMemo(() => buildScopeIndex(types), [types]);
  const [query, setQuery] = useState(initialQuery.slice(0, 80));
  const result = query.trim() ? searchInScope(query, index, outOfScopeTerms) : null;
  const tracker = useRef<ReturnType<typeof createSearchGapTracker> | null>(null);

  useEffect(() => {
    tracker.current = createSearchGapTracker({
      onGap: (text, reason) =>
        logDemandGap({ oemNumber: "", partName: "", make: "", model: "", year: 0, cityName: "", searchText: text, reason }),
    });
    return () => tracker.current?.leave();
  }, []);

  const matches = result ? [...(result.best ? [result.best] : []), ...result.near] : [];

  function pick(key: string) {
    tracker.current?.pick();
    router.push(`/parts?part=${key}`);
  }

  return (
    <section className="form-block parts-search">
      <label className="label" htmlFor={`${id}-q`}>
        ابحث عن القطعة بالاسم اللي تعرفه
      </label>
      <div className="search-field">
        <Icon name="search" size={18} />
        <input
          id={`${id}-q`}
          name="q"
          className="input"
          type="search"
          value={query}
          placeholder="مثل: دينمو، سلف، كمبروسر، بواجي"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            const r = next.trim() ? searchInScope(next, index, outOfScopeTerms) : null;
            tracker.current?.input(next, Boolean(r?.failed));
          }}
          onBlur={() => tracker.current?.leave()}
        />
      </div>

      <div aria-live="polite">
        {result?.outOfScope && (
          <div className="scope-note" role="status">
            <Icon name="info" size={18} />
            <span>{OUT_OF_SCOPE_MESSAGE}</span>
          </div>
        )}
        {result && !result.outOfScope && matches.length > 0 && (
          <ul className="search-results" aria-label="نتائج البحث">
            {matches.map((m, i) => (
              <li key={m.type.key}>
                <button type="button" className="search-hit" onClick={() => pick(m.type.key)}>
                  <span>
                    <span className="search-hit-name">{m.type.name}</span>
                    {!m.matchedIsName && m.matchedText && <span className="search-hit-also"> «{m.matchedText}»</span>}
                  </span>
                  {i === 0 && result.best && <span className="tag tag-accent">أفضل تطابق</span>}
                  <Icon name="chevronLeft" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {result && !result.outOfScope && matches.length === 0 && (
          <div className="scope-note" role="status">
            <Icon name="search" size={18} />
            <span>
              ما لقينا «{query.trim()}». اكتبها بطريقة ثانية، أو{" "}
              <a
                className="sec-link"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => tracker.current?.notFound()}
                href={buildWhatsAppLink(
                  buildPartNotFoundMessage({ vehicle: vehicleLabel ? { label: vehicleLabel, vin: "" } : null, searchText: query.trim() }),
                )}
              >
                اسألنا على واتساب
              </a>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

interface PartRequestInput {
  notes: string;
  details: { label: string; value: string }[];
  daysMin: number;
  daysMax: number;
}

/** بطاقة القطعة: الجودتان بضمانهما، وطريقة الاستلام ووعدها بالأيام، والملاحظات، ثم الإرسال */
function PartRequest({
  type,
  categoryName,
  grades,
  rules,
  vehicleBar,
  ready,
  onBack,
  onSubmit,
}: {
  type: PartTypeRow;
  categoryName: string;
  grades: GradeRow[];
  rules: WarrantyRuleRow[];
  vehicleBar: ReactNode;
  ready: boolean;
  onBack: () => void;
  onSubmit: (input: PartRequestInput) => void;
}) {
  const [grade, setGrade] = useState<GradeKey>(grades[0]?.key ?? "agency");
  const [mode, setMode] = useState<PromiseMode>("fit");
  const [cityName, setCityName] = useState(CENTER_CITY.n);
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.scrollIntoView({ block: "start" });
  }, []);

  const city = CITIES.find((c) => c.n === cityName) ?? CENTER_CITY;
  const promise = offerPromise(null, mode === "fit" ? CENTER_CITY : city, mode);
  const fitPromise = offerPromise(null, CENTER_CITY, "fit");
  const shipPromise = offerPromise(null, city, "ship");
  const gradeName = grades.find((g) => g.key === grade)?.name ?? "";

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!ready) return;
    onSubmit({
      notes: notes.trim(),
      details: [
        { label: "الجودة", value: gradeName },
        { label: "طريقة الاستلام", value: mode === "fit" ? `تركيب في مركز ${CENTER.city}` : `توصيل إلى ${city.n}` },
        { label: "الوعد", value: `خلال ${dayRangeWord(promise.daysMin, promise.days)} من الدفع` },
      ],
      daysMin: promise.daysMin,
      daysMax: promise.days,
    });
  }

  return (
    <>
      <form id="part-form" onSubmit={submit} noValidate aria-labelledby="part-title">
        <button type="button" className="retreat" onClick={onBack}>
          <Icon name="chevronRight" size={16} />
          كل القطع
        </button>
        <div className="lede" style={{ marginTop: 10 }}>
          <span className="t-eyebrow">{categoryName}</span>
          <h2 id="part-title" ref={titleRef} tabIndex={-1} className="part-title">
            {type.name}
          </h2>
          {type.synonyms.length > 0 && <p>يعرفها السوق أيضاً: {type.synonyms.slice(0, 3).join("، ")}</p>}
        </div>

        <div className="form-block">
          <Choice<GradeKey>
            legend="الجودة"
            name="grade"
            value={grade}
            onChange={setGrade}
            variant="cards"
            options={grades.map((g) => {
              const months = warrantyMonthsFor(rules, type.category_key, g.key);
              return {
                value: g.key,
                label: (
                  <span className="choice-price-row">
                    <span>{g.name}</span>{" "}
                    <span className="choice-price">السعر بعد التأكيد</span>
                  </span>
                ),
                hint: months !== null ? `ضمان ${monthsWord(months)} يشمل القطعة والتركيب عندنا` : WARRANTY_PENDING_LINE,
              };
            })}
          />
        </div>

        <div className="form-block">
          <Choice<PromiseMode>
            legend="طريقة الاستلام"
            name="pickup"
            value={mode}
            onChange={setMode}
            variant="cards"
            options={[
              { value: "fit", label: `تركيب في مركز ${CENTER.city}`, hint: pickupHint(fitPromise.daysMin, fitPromise.days) },
              { value: "ship", label: "توصيل إلى مدينتك", hint: pickupHint(shipPromise.daysMin, shipPromise.days) },
            ]}
          />
          {mode === "ship" && (
            <div style={{ marginTop: 10 }}>
              <label className="label" htmlFor="part-city">
                المدينة
              </label>
              <select id="part-city" name="city" autoComplete="off" value={cityName} onChange={(e) => setCityName(e.target.value)}>
                {CITIES.map((c) => (
                  <option key={c.n} value={c.n}>
                    {c.n}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="form-block">{vehicleBar}</div>
        {tried && !ready && (
          <p className="form-error" role="alert">
            اختر سيارتك عشان نأكد التوافق.
          </p>
        )}

        <div className="form-block">
          <label className="label" htmlFor="part-notes">
            ملاحظات <span style={{ fontWeight: 400, color: "var(--muted)" }}>(اختياري)</span>
          </label>
          <textarea
            id="part-notes"
            name="notes"
            autoComplete="off"
            className="textarea"
            rows={3}
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثل: السيارة تطفي فجأة، أو لمبة البطارية شابة"
          />
        </div>

        <div className="memo">
          <b>ما تدفع شي الحين.</b> نأكد التوفر والسعر بجودة {gradeName}، ويوصلك على واتساب خلال 12 ساعة كحد أقصى التأكيد والمبلغ ورابط الدفع.
          والوعد يبدأ من لحظة الدفع.
        </div>
        <p className="hint" style={{ marginTop: 10 }}>
          <Link href="/booking?service=electrical-check" className="sec-link">
            ما تعرف وش القطعة؟ احجز فحص كهرباء
          </Link>
        </p>
      </form>
      <ActionBar>
        <button type="submit" form="part-form" className="btn btn-primary btn-lg" aria-disabled={!ready}>
          <Icon name="send" size={20} />
          أرسل الطلب
        </button>
      </ActionBar>
    </>
  );
}
