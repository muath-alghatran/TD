"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { deleteRateAction, deleteZoneAction, saveRateAction, saveZoneAction } from "@/lib/actions/admin/fees";
import type { RateView, ZoneView } from "@/lib/db/admin/fees";
import { parsePositiveDecimal, FEE_MESSAGES, MAX_RATE_KG } from "@/lib/validation/admin/fees";
import { formatRiyal, parseRiyalToHalalas } from "@/lib/xlsx/money";
import { Chip } from "../kit/Chip";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { useAdminHref } from "../shell/AdminHref";
import { kgText, LANE_LABEL } from "./format";

type Lane = "parcel" | "freight";

interface Pending {
  title: string;
  details: string[];
  confirmLabel: string;
  tone?: "default" | "danger";
  acknowledge?: string;
  run: () => Promise<string | null>;
}

function ratesOf(zone: ZoneView, lane: Lane): RateView[] {
  return lane === "parcel" ? zone.parcel : zone.freight;
}

function RateRow({ zone, rate, ask }: { zone: ZoneView; rate: RateView; ask: (p: Pending) => void }) {
  const [editing, setEditing] = useState(false);
  const [weight, setWeight] = useState(String(rate.max_weight_kg));
  const [fee, setFee] = useState(formatRiyal(rate.fee).replace(/,/g, ""));
  const [errors, setErrors] = useState<{ weight?: string; fee?: string }>({});
  const router = useRouter();
  const toast = useToast();
  const label = `${LANE_LABEL[rate.lane]} حتى ${kgText(rate.max_weight_kg)}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    const w = parsePositiveDecimal(weight, MAX_RATE_KG);
    const f = parseRiyalToHalalas(fee);
    const next: typeof errors = {};
    if (w === null) next.weight = FEE_MESSAGES.weight;
    if (!f.ok) next.fee = FEE_MESSAGES.fee;
    setErrors(next);
    if (w === null || !f.ok) return;
    if (w === rate.max_weight_kg && f.halalas === rate.fee) return setEditing(false);
    ask({
      title: `تعديل شريحة ${zone.name}`,
      details: [
        `${label}: ${formatRiyal(rate.fee)} ر.س`,
        `تصير: ${LANE_LABEL[rate.lane]} حتى ${kgText(w)}: ${formatRiyal(f.halalas)} ر.س`,
        "الطلبات الجديدة تحسب رسمها من الشريحة الجديدة. الطلبات المعتمدة ما تتغير.",
      ],
      confirmLabel: "احفظ الشريحة",
      run: async () => {
        const result = await saveRateAction({ id: rate.id, fee_zone_id: zone.id, lane: rate.lane, max_weight_kg: weight, fee });
        if (!result.ok) return result.error;
        toast.show({ message: `انحفظت شريحة ${label}`, tone: "success" });
        setEditing(false);
        router.refresh();
        return null;
      },
    });
  }

  if (editing) {
    return (
      <tr>
        <td colSpan={3}>
          <form className="adm-fe-form" onSubmit={submit} noValidate aria-label={`تعديل ${label}`}>
            <Field label="الحد الأعلى (كجم)" error={errors.weight}>
              {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={weight} onChange={(e) => setWeight(e.target.value)} />}
            </Field>
            <Field label="الرسم (ر.س)" error={errors.fee}>
              {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={fee} onChange={(e) => setFee(e.target.value)} />}
            </Field>
            <div className="adm-fe-form-actions">
              <button type="submit" className="btn btn-primary btn-sm">
                راجع التعديل
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
                ألغِ
              </button>
            </div>
          </form>
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <td className="num">{kgText(rate.max_weight_kg)}</td>
      <td className="num">{formatRiyal(rate.fee)} ر.س</td>
      <td>
        <div className="adm-fe-form-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(true)} aria-label={`عدّل شريحة ${zone.name}: ${label}`}>
            عدّل
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label={`احذف شريحة ${zone.name}: ${label}`}
            onClick={() =>
              ask({
                title: `حذف شريحة ${zone.name}`,
                details: [
                  `تنحذف شريحة ${label} (${formatRiyal(rate.fee)} ر.س).`,
                  "الوزن اللي كانت تغطيه يروح للشريحة الأكبر، وإن ما بقي أكبر يصير الشحن «بعد التأكيد» ويظهر لك في طلبات التسعير.",
                  "ما فيه تراجع: تقدر تعيد إضافتها بنفس الحد والرسم.",
                ],
                confirmLabel: "احذف الشريحة",
                tone: "danger",
                acknowledge: "فهمت أن الشريحة تنحذف",
                run: async () => {
                  const result = await deleteRateAction({ id: rate.id });
                  if (!result.ok) return result.error;
                  toast.show({ message: `انحذفت شريحة ${label}`, tone: "success" });
                  router.refresh();
                  return null;
                },
              })
            }
          >
            احذف
          </button>
        </div>
      </td>
    </tr>
  );
}

function AddRate({ zone, lane, ask }: { zone: ZoneView; lane: Lane; ask: (p: Pending) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [weight, setWeight] = useState("");
  const [fee, setFee] = useState("");
  const [errors, setErrors] = useState<{ weight?: string; fee?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const w = parsePositiveDecimal(weight, MAX_RATE_KG);
    const f = parseRiyalToHalalas(fee);
    const next: typeof errors = {};
    if (w === null) next.weight = FEE_MESSAGES.weight;
    if (!f.ok) next.fee = FEE_MESSAGES.fee;
    setErrors(next);
    if (w === null || !f.ok) return;
    ask({
      title: `إضافة شريحة لـ${zone.name}`,
      details: [
        `${LANE_LABEL[lane]}: كل وزن محتسب حتى ${kgText(w)} (وفوق الشريحة اللي قبلها) رسمه ${formatRiyal(f.halalas)} ر.س.`,
        "تنطبق على الطلبات الجديدة فور الحفظ. الطلبات المعتمدة ما تتغير.",
      ],
      confirmLabel: "أضف الشريحة",
      run: async () => {
        const result = await saveRateAction({ fee_zone_id: zone.id, lane, max_weight_kg: weight, fee });
        if (!result.ok) return result.error;
        toast.show({ message: `انضافت شريحة ${LANE_LABEL[lane]} حتى ${kgText(w)}`, tone: "success" });
        setWeight("");
        setFee("");
        router.refresh();
        return null;
      },
    });
  }

  return (
    <form className="adm-fe-form" onSubmit={submit} noValidate aria-label={`شريحة جديدة: ${zone.name}، ${LANE_LABEL[lane]}`}>
      <Field label="حتى (كجم)" error={errors.weight}>
        {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={weight} onChange={(e) => setWeight(e.target.value)} />}
      </Field>
      <Field label="الرسم (ر.س)" error={errors.fee}>
        {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={fee} onChange={(e) => setFee(e.target.value)} />}
      </Field>
      <div className="adm-fe-form-actions">
        <button type="submit" className="btn btn-secondary btn-sm">
          أضف شريحة {LANE_LABEL[lane]}
        </button>
      </div>
    </form>
  );
}

function LaneTable({ zone, lane, ask }: { zone: ZoneView; lane: Lane; ask: (p: Pending) => void }) {
  const rates = ratesOf(zone, lane);
  return (
    <div className="adm-fe-lane">
      <h4>{LANE_LABEL[lane]}</h4>
      {rates.length === 0 ? (
        <p className="adm-xl-note">ما فيه شرائح. {lane === "parcel" ? "بدونها يصير شحن الطرود «بعد التأكيد»." : "بدونها يصير نقل المدن «بعد التأكيد»."}</p>
      ) : (
        <table className="adm-fe-table">
          <caption className="visually-hidden">
            شرائح {LANE_LABEL[lane]} لمنطقة {zone.name}
          </caption>
          <thead>
            <tr>
              <th scope="col">حتى</th>
              <th scope="col">الرسم</th>
              <th scope="col">
                <span className="visually-hidden">إجراءات</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <RateRow key={`${r.id}-${r.max_weight_kg}-${r.fee}`} zone={zone} rate={r} ask={ask} />
            ))}
          </tbody>
        </table>
      )}
      <AddRate zone={zone} lane={lane} ask={ask} />
    </div>
  );
}

function ZoneCard({ zone, ask }: { zone: ZoneView; ask: (p: Pending) => void }) {
  const router = useRouter();
  const toast = useToast();
  const href = useAdminHref();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(zone.name);
  const [error, setError] = useState<string | undefined>();

  function rename(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next || next.length > 60) return setError(FEE_MESSAGES.name);
    setError(undefined);
    if (next === zone.name) return setRenaming(false);
    ask({
      title: `تغيير اسم المنطقة`,
      details: [`«${zone.name}» تصير «${next}».`, "الاسم يظهر في اللوحة وأساس الرسوم المحفوظ مع الطلبات الجديدة."],
      confirmLabel: "غيّر الاسم",
      run: async () => {
        const result = await saveZoneAction({ id: zone.id, name: next });
        if (!result.ok) return result.error;
        toast.show({ message: `صار الاسم «${next}»`, tone: "success" });
        setRenaming(false);
        router.refresh();
        return null;
      },
    });
  }

  return (
    <li className="card adm-fe-card" aria-label={`منطقة ${zone.name}`}>
      <div className="adm-fe-head">
        {renaming ? (
          <form className="adm-fe-form" onSubmit={rename} noValidate aria-label="تغيير اسم المنطقة">
            <Field label="اسم المنطقة" error={error}>
              {(p) => <input {...p} className="input" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
            <div className="adm-fe-form-actions">
              <button type="submit" className="btn btn-primary btn-sm">
                راجع الاسم
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRenaming(false)}>
                ألغِ
              </button>
            </div>
          </form>
        ) : (
          <>
            <h3 className="adm-sec-title">{zone.name}</h3>
            <div className="adm-fe-form-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRenaming(true)} aria-label={`غيّر اسم منطقة ${zone.name}`}>
                غيّر الاسم
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={`احذف منطقة ${zone.name}`}
                onClick={() =>
                  ask({
                    title: `حذف منطقة ${zone.name}`,
                    details: [
                      `تنحذف المنطقة وكل شرائحها (${zone.parcel.length + zone.freight.length}).`,
                      zone.cities.length > 0 ? `فيها ${zone.cities.length} مدينة: انقلها أول وإلا يُرفض الحذف.` : "ما فيها مدن.",
                      "ما فيه تراجع: تعيد إنشاءها وشرائحها من جديد.",
                    ],
                    confirmLabel: "احذف المنطقة",
                    tone: "danger",
                    acknowledge: "فهمت أن المنطقة وشرائحها تنحذف",
                    run: async () => {
                      const result = await deleteZoneAction({ id: zone.id });
                      if (!result.ok) return result.error;
                      toast.show({ message: `انحذفت منطقة ${zone.name}`, tone: "success" });
                      router.refresh();
                      return null;
                    },
                  })
                }
              >
                احذف
              </button>
            </div>
          </>
        )}
      </div>

      <div className="adm-fe-chips" aria-label={`مدن منطقة ${zone.name}`}>
        {zone.cities.length === 0 ? (
          <span className="adm-xl-note">ما فيه مدن مربوطة بهذي المنطقة.</span>
        ) : (
          zone.cities.map((c) => (
            <Chip key={c.id} tone={c.active ? "ok" : "outline"}>
              {c.name_ar}
              {c.active ? "" : " (غير مفعلة)"}
            </Chip>
          ))
        )}
        <Link href={href("/shipping/cities")} className="adm-fe-link">
          غيّر منطقة المدينة من صفحة المدن
        </Link>
      </div>

      <LaneTable zone={zone} lane="parcel" ask={ask} />
      <LaneTable zone={zone} lane="freight" ask={ask} />
    </li>
  );
}

export function ZoneCards({ zones }: { zones: ZoneView[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<Pending | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>();

  function addZone(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next || next.length > 60) return setError(FEE_MESSAGES.name);
    setError(undefined);
    setPending({
      title: "إضافة منطقة رسوم",
      details: [`تنضاف منطقة «${next}» بلا شرائح.`, "ما تظهر لها رسوم قبل ما تضيف شرائح الوزن وتربط مدينة بها من صفحة المدن."],
      confirmLabel: "أضف المنطقة",
      run: async () => {
        const result = await saveZoneAction({ name: next });
        if (!result.ok) return result.error;
        toast.show({ message: `انضافت منطقة ${next}`, tone: "success" });
        setName("");
        router.refresh();
        return null;
      },
    });
  }

  return (
    <div className="adm-fe-zones">
      {zones.length === 0 ? (
        <EmptyState icon="truck" title="ما أضفت مناطق رسوم بعد" heading={3}>
          أضف أول منطقة بالاسم، ثم شرائح وزنها، ثم اربط مدنها من صفحة المدن.
        </EmptyState>
      ) : (
        <ul className="adm-fe-grid" aria-label="مناطق الرسوم">
          {zones.map((z) => (
            <ZoneCard key={`${z.id}-${z.name}`} zone={z} ask={setPending} />
          ))}
        </ul>
      )}
      <form className="card adm-fe-card adm-fe-add-zone" onSubmit={addZone} noValidate aria-label="منطقة رسوم جديدة">
        <h3 className="adm-sec-title">منطقة جديدة</h3>
        <div className="adm-fe-form">
          <Field label="اسم المنطقة" error={error}>
            {(p) => <input {...p} className="input" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <div className="adm-fe-form-actions">
            <button type="submit" className="btn btn-secondary btn-sm">
              أضف منطقة
            </button>
          </div>
        </div>
      </form>
      {pending ? (
        <ConfirmDialog
          open
          onClose={() => setPending(null)}
          title={pending.title}
          details={pending.details}
          confirmLabel={pending.confirmLabel}
          tone={pending.tone}
          acknowledge={pending.acknowledge}
          onConfirm={pending.run}
        />
      ) : null}
    </div>
  );
}
