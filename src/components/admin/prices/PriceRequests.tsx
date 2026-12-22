"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { priceRequestsVersion, resolvePriceRequestAction } from "@/lib/actions/admin/prices";
import type { PriceRequestView } from "@/lib/db/admin/prices";
import type { DbDriver } from "@/lib/db/exec/types";
import type { PriceScope } from "@/lib/db/types";
import { useLiveChanges } from "@/lib/live/use-live";
import { parseMonthsInput, parseSarInput, PRICE_MESSAGES } from "@/lib/validation/admin/prices";
import { Chip } from "../kit/Chip";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { CountdownBadge } from "../kit/CountdownBadge";
import { EmptyState } from "../kit/EmptyState";
import { Field } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { useAdminHref } from "../shell/AdminHref";
import { PRICE_TYPE_LABELS, SCOPE_LABELS, monthsText, priceText } from "./format";

interface Review {
  halalas: number;
  scope: PriceScope;
  months: number | null;
}

function scopeText(scope: PriceScope, vehicle: string): string {
  return scope === "generation" && vehicle ? `${SCOPE_LABELS.generation} (${vehicle})` : SCOPE_LABELS[scope];
}

function RequestCard({ pr }: { pr: PriceRequestView }) {
  const router = useRouter();
  const toast = useToast();
  const href = useAdminHref();
  const [price, setPrice] = useState("");
  const [warranty, setWarranty] = useState("");
  const [scope, setScope] = useState<PriceScope>(pr.scopes[0]);
  const [errors, setErrors] = useState<{ price?: string; warranty?: string }>({});
  const [review, setReview] = useState<Review | null>(null);
  const showWarranty = pr.item_type === "part" && scope !== "request";

  function submit(event: FormEvent) {
    event.preventDefault();
    const p = parseSarInput(price);
    const next: typeof errors = {};
    if (!p.ok || p.halalas === null) next.price = p.ok || p.reason === "format" ? PRICE_MESSAGES.price : PRICE_MESSAGES.price_max;
    const w = showWarranty ? parseMonthsInput(warranty) : null;
    if (w && !w.ok) next.warranty = PRICE_MESSAGES.warranty;
    if (Object.keys(next).length > 0 || !p.ok || p.halalas === null) return setErrors(next);
    setErrors({});
    setReview({ halalas: p.halalas, scope, months: w && w.ok ? w.months : null });
  }

  async function confirm(): Promise<string | null> {
    if (!review) return null;
    const result = await resolvePriceRequestAction({
      price_request_id: pr.id,
      price: review.halalas,
      scope: review.scope,
      ...(review.months !== null ? { warranty_months: review.months } : {}),
    });
    if (!result.ok) return result.error;
    toast.show({ message: `سُعّر ${pr.label}: ${priceText(review.halalas)}`, tone: "success" });
    setReview(null);
    router.refresh();
    return null;
  }

  const title = `${pr.label}${pr.grade_name ? ` · ${pr.grade_name}` : ""}${pr.quantity > 1 ? ` × ${pr.quantity}` : ""}`;
  return (
    <li className="card adm-pq">
      <div className="adm-pq-head">
        <div className="adm-pq-title">
          <h3 className="adm-sec-title">{title}</h3>
          <span className="adm-pc-sub">
            {PRICE_TYPE_LABELS[pr.item_type as keyof typeof PRICE_TYPE_LABELS] ?? "رسوم الشحن"}
            {pr.vehicle_label ? ` · ${pr.vehicle_label}` : ""}
          </span>
        </div>
        {pr.due || pr.paused ? <CountdownBadge due={pr.due} paused={pr.paused} frozenMs={pr.remaining_ms} /> : <Chip tone="outline">بعد الاعتماد</Chip>}
      </div>
      <p className="adm-pc-sub">
        <Link href={href(`/orders/${pr.request.code}`)} className="adm-pr-link">
          الطلب {pr.request.code}
        </Link>{" "}
        · {pr.request.customer_name}
      </p>
      <form className="adm-pq-form" onSubmit={submit} noValidate>
        <fieldset className="adm-pq-scope">
          <legend className="label">لمن يُحفظ السعر</legend>
          {pr.scopes.map((s) => (
            <label key={s} className="adm-pq-radio">
              <input type="radio" name={`scope-${pr.id}`} value={s} checked={scope === s} onChange={() => setScope(s)} />
              <span>{scopeText(s, pr.vehicle_label)}</span>
            </label>
          ))}
        </fieldset>
        <div className="adm-pq-fields">
          <Field label="السعر بالريال" error={errors.price}>
            {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} />}
          </Field>
          {showWarranty ? (
            <Field label="الضمان بالأشهر" optional error={errors.warranty}>
              {(p) => <input {...p} className="input" inputMode="numeric" dir="ltr" autoComplete="off" value={warranty} onChange={(e) => setWarranty(e.target.value)} />}
            </Field>
          ) : null}
        </div>
        <div className="adm-pc-actions">
          <button type="submit" className="btn btn-primary btn-sm">
            راجع التسعير
          </button>
        </div>
      </form>
      {review ? (
        <ConfirmDialog
          open
          onClose={() => setReview(null)}
          title={`تسعير ${pr.label}`}
          details={[
            `السعر: ${priceText(review.halalas)}${review.months !== null ? ` · ضمان ${monthsText(review.months)}` : ""}`,
            `يُحفظ: ${scopeText(review.scope, pr.vehicle_label)}`,
            review.scope === "request" ? "ما يتغير سعر الموقع، يُسعَّر هذا الطلب فقط" : "يظهر السعر في الموقع خلال ثوانٍ",
            "يظهر السعر في طلب العميل",
          ]}
          confirmLabel="سعّر البند"
          onConfirm={confirm}
        />
      ) : null}
    </li>
  );
}

/**
 * طلبات التسعير المفتوحة (برومت v3.0 §5.4، القرار 13): مرتبة بالوقت الباقي لوعد الرد (12 ساعة بالدوام)،
 * ولكل بند سعره «لهذه السيارة» أو «عام» أو «لهذا الطلب فقط» (price_request_resolve). تتحدث وحدها حين يصل
 * طلب جديد (التحديث الحي).
 */
export function PriceRequests({ requests, driver }: { requests: readonly PriceRequestView[]; driver: DbDriver }) {
  const router = useRouter();
  useLiveChanges({ driver, table: "price_requests", poll: priceRequestsVersion, onChange: () => router.refresh() });
  if (requests.length === 0) {
    return (
      <EmptyState icon="inbox" title="ما فيه طلبات تسعير مفتوحة">
        لما يطلب عميل قطعة أو خدمة بلا سعر، يوصلك طلب هنا بوقته الباقي. السعر العام تحطه من «القطع» أو «شغل اليد» عشان ما يتكرر الطلب.
      </EmptyState>
    );
  }
  return (
    <ul className="adm-pq-list" aria-label="طلبات التسعير المفتوحة">
      {requests.map((pr) => (
        <RequestCard key={pr.id} pr={pr} />
      ))}
    </ul>
  );
}
