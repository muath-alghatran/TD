"use client";

import { useEffect, useMemo, useState } from "react";
import { Field, FormRow } from "@/components/admin/kit/Field";
import { approveOrderAction, slotLoadAction } from "@/lib/actions/admin/orders";
import { depositAmount } from "@/lib/domain/pricing";
import type { PaymentType } from "@/lib/domain/types";
import { formatSar } from "@/lib/money";
import { ActionDialog } from "./ActionDialog";
import type { ApproveContext, OrderCore } from "./types";
import { useRun } from "./use-run";

const TYPE_NAMES: Record<PaymentType, string> = {
  full: "المبلغ كامل برابط دفع",
  deposit: "عربون برابط دفع",
  cash: "كاش في المركز",
};

interface SlotLoad {
  time: string;
  total: number;
  alignment: number;
  electrical: number;
}

/**
 * «اعتمد» (برومت v3.0 §5.3): المبلغ محسوب من البنود والرسوم ولا يُكتب، والمشرف يختار نوعه فقط (كامل،
 * أو عربون بنسبة القائد وبدونها يختفي، أو كاش في المركز؛ والتوصيل كامل فقط)، والمصدر الواحد مع حجز مخزون
 * حائل، والموعد مع السعة لما يُعمل في المركز.
 */
export function ApproveDialog({
  open,
  onClose,
  order,
  ctx,
}: {
  open: boolean;
  onClose: () => void;
  order: OrderCore;
  ctx: ApproveContext;
}) {
  const run = useRun();
  const delivery =
    order.fulfillment === "ship" || order.fulfillment === "local";
  const deposit =
    ctx.deposit_percent != null &&
    ctx.deposit_percent > 0 &&
    ctx.deposit_percent < 100
      ? ctx.deposit_percent
      : null;
  const types = useMemo<PaymentType[]>(
    () =>
      delivery
        ? ["full"]
        : deposit
          ? ["full", "deposit", "cash"]
          : ["full", "cash"],
    [delivery, deposit],
  );
  const [type, setType] = useState<PaymentType>("full");
  const isPart = order.kind === "part";
  const [origin, setOrigin] = useState<string>(
    isPart
      ? (ctx.origins.find((o) => o.id === "hail")?.id ??
          ctx.origins[0]?.id ??
          "")
      : "",
  );
  const [date, setDate] = useState(order.slot_date ?? "");
  const [time, setTime] = useState(order.slot_time ?? "");
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [load, setLoad] = useState<SlotLoad[] | null>(null);

  const total = order.total;
  const amount =
    total == null
      ? null
      : type === "deposit" && deposit
        ? depositAmount(total, deposit)
        : total;

  useEffect(() => {
    if (!ctx.needs_slot || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let live = true;
    void slotLoadAction(date).then((r) => {
      if (live) setLoad(r.ok ? r.load : null);
    });
    return () => {
      live = false;
    };
  }, [date, ctx.needs_slot]);

  const closed =
    date !== "" &&
    ctx.slot_rules.closed_weekdays.includes(
      new Date(`${date}T00:00:00Z`).getUTCDay(),
    );
  const slotOk =
    !ctx.needs_slot ||
    (/^\d{4}-\d{2}-\d{2}$/.test(date) && time !== "" && !closed);
  const hailItems =
    origin === "hail"
      ? order.items.filter((i) => i.item_type === "part" && i.stock.length > 0)
      : [];
  const reservations = hailItems
    .map((i) => ({
      request_item_id: i.id,
      inventory_id: picks[i.id] ?? "",
      quantity: i.quantity,
    }))
    .filter((r) => r.inventory_id !== "");
  const overStock = hailItems.some((i) => {
    const pick = picks[i.id];
    return pick
      ? (i.stock.find((s) => s.inventory_id === pick)?.available ?? 0) <
          i.quantity
      : false;
  });
  const riyadhTerms =
    origin === "riyadh"
      ? ctx.suppliers.filter((s) => s.return_terms || s.warranty_terms)
      : [];
  const loadFor = (t: string) => load?.find((l) => l.time === t);
  const capacityText = (t: string): string | null => {
    const l = loadFor(t);
    if (!l) return null;
    const parts: string[] = [];
    for (const g of ctx.service_groups) {
      const cap = ctx.slot_rules.capacity[g];
      const used = g === "alignment" ? l.alignment : l.electrical;
      parts.push(
        `${g === "alignment" ? "ميزان" : "كهرباء"} ${used}${cap != null ? `/${cap}` : ""}`,
      );
    }
    return parts.length > 0 ? parts.join("، ") : `${l.total} حجوزات`;
  };
  const isFull = (t: string): boolean => {
    const l = loadFor(t);
    if (!l) return false;
    return ctx.service_groups.some((g) => {
      const cap = ctx.slot_rules.capacity[g];
      return (
        cap != null && (g === "alignment" ? l.alignment : l.electrical) >= cap
      );
    });
  };

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      wide
      title={`اعتمد الطلب ${order.code}`}
      confirmLabel={
        amount != null
          ? `اعتمد الطلب بمبلغ ${formatSar(amount)} ر.س`
          : "اعتمد الطلب"
      }
      disabled={
        (isPart && origin === "") || !slotOk || overStock || amount == null
      }
      details={[
        amount != null ? (
          <>
            المبلغ المطلوب <b>{formatSar(amount)} ر.س</b> ({TYPE_NAMES[type]})
            محسوب من البنود والرسوم.
          </>
        ) : (
          "المبلغ يُحسب من البنود والرسوم."
        ),
        "تتثبت الأسعار والضمان في كل بند ولا يتغير شيء بعدها.",
        origin === "hail" && reservations.length > 0
          ? "تُحجز كمية البنود من مخزون حائل وتثبت بالدفع."
          : "الرسالة تتجهز لك لتفتحها للعميل، والمهلة تبدأ بزر «أرسلتها».",
      ]}
      onConfirm={() =>
        run(
          () =>
            approveOrderAction({
              request_id: order.id,
              expected: "requested",
              payment_type: type,
              origin_id: isPart ? origin : null,
              approved_date: ctx.needs_slot ? date : null,
              approved_time: ctx.needs_slot ? time : null,
              reservations: origin === "hail" ? reservations : [],
            }),
          `اعتُمد الطلب ${order.code}، جهّز رسالة العميل من الأسفل`,
        )
      }
    >
      <fieldset className="adm-ord-fieldset">
        <legend className="label">نوع المبلغ</legend>
        <div className="adm-ord-radios">
          {types.map((t) => (
            <label key={t} className="adm-check">
              <input
                type="radio"
                name="payment_type"
                checked={type === t}
                onChange={() => setType(t)}
              />
              <span>
                {TYPE_NAMES[t]}
                {t === "deposit" && deposit ? ` (${deposit}%)` : ""}
              </span>
            </label>
          ))}
        </div>
        {delivery ? (
          <p className="hint">طلب التوصيل بالمبلغ كاملاً فقط.</p>
        ) : null}
        {!delivery && deposit == null ? (
          <p className="hint">
            العربون غير مفعّل: القائد يحدد نسبته من الإعدادات.
          </p>
        ) : null}
      </fieldset>

      {isPart ? (
        <Field label="مصدر القطع" hint="الوعد يُحسب من المصدر الذي تختاره">
          {(p) => (
            <select
              {...p}
              className="input"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
            >
              {ctx.origins.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}

      {hailItems.length > 0 ? (
        <fieldset className="adm-ord-fieldset">
          <legend className="label">حجز من مخزون حائل</legend>
          {hailItems.map((i) => (
            <Field
              key={i.id}
              label={`${i.label} × ${i.quantity}`}
              error={
                picks[i.id] &&
                (i.stock.find((s) => s.inventory_id === picks[i.id])
                  ?.available ?? 0) < i.quantity
                  ? "الكمية المتاحة أقل من المطلوب"
                  : null
              }
            >
              {(p) => (
                <select
                  {...p}
                  className="input"
                  value={picks[i.id] ?? ""}
                  onChange={(e) =>
                    setPicks((prev) => ({ ...prev, [i.id]: e.target.value }))
                  }
                >
                  <option value="">بلا حجز (يُوفَّر لاحقاً)</option>
                  {i.stock.map((s) => (
                    <option key={s.inventory_id} value={s.inventory_id}>
                      {s.sku} — متاح {s.available}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ))}
        </fieldset>
      ) : null}

      {riyadhTerms.length > 0 ? (
        <div className="adm-ord-note">
          <p className="label">شروط المورد</p>
          <ul>
            {riyadhTerms.map((s) => (
              <li key={s.code}>
                <b>{s.name}</b>
                {s.return_terms ? ` — الإرجاع: ${s.return_terms}` : ""}
                {s.warranty_terms ? ` — الضمان: ${s.warranty_terms}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {ctx.needs_slot ? (
        <FormRow cols={2}>
          <Field
            label="تاريخ الموعد"
            error={closed ? "اليوم إجازة المركز" : null}
            required
          >
            {(p) => (
              <input
                {...p}
                type="date"
                className="input t-data"
                dir="ltr"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            )}
          </Field>
          <Field
            label="وقت الموعد"
            hint={
              time && capacityText(time)
                ? `الحجوزات: ${capacityText(time)}`
                : "مرتبط بسعة كل مجموعة خدمة"
            }
            required
          >
            {(p) => (
              <select
                {...p}
                className="input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              >
                <option value="">اختر الموعد</option>
                {ctx.slot_rules.periods.map((period) => (
                  <optgroup key={period.name} label={period.name}>
                    {period.slots.map((s) => (
                      <option
                        key={s}
                        value={s}
                        disabled={isFull(s) && s !== order.slot_time}
                      >
                        {s}
                        {capacityText(s) ? ` — ${capacityText(s)}` : ""}
                        {isFull(s) ? " (ممتلئ)" : ""}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
          </Field>
        </FormRow>
      ) : null}
    </ActionDialog>
  );
}
