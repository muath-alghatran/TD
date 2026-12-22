"use client";

import { Chip } from "@/components/admin/kit/Chip";
import { useConfirm } from "@/components/admin/kit/ConfirmDialog";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { useToast } from "@/components/admin/kit/Toast";
import { formatDayTime } from "@/components/admin/kit/time";
import { decideDiscountAction } from "@/lib/actions/admin/orders";
import { formatSar } from "@/lib/money";
import { useRun } from "./use-run";

export interface DiscountView {
  id: string;
  amount: number | null;
  percent: number | null;
  reason: string;
  status: "open" | "approved" | "rejected";
  decision_note: string | null;
  at: string;
  requested_by_name: string | null;
}

const STATUS: Record<
  DiscountView["status"],
  { label: string; tone: "live" | "accent" | "dashed" }
> = {
  open: { label: "ينتظر قرار القائد", tone: "live" },
  approved: { label: "قُبل", tone: "accent" },
  rejected: { label: "رُفض", tone: "dashed" },
};

/** طلبات الخصم على الطلب: القائد يقبل أو يرفض الطلب المفتوح بتأكيد */
export function DiscountList({
  discounts,
  isLeader,
  code,
}: {
  discounts: DiscountView[];
  isLeader: boolean;
  code: string;
}) {
  const run = useRun();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  if (discounts.length === 0) return null;

  async function decide(d: DiscountView, approve: boolean) {
    const what =
      d.percent != null ? `${d.percent}%` : `${formatSar(d.amount ?? 0)} ر.س`;
    const ok = await confirm({
      title: `${approve ? "اقبل" : "ارفض"} خصم ${what} على ${code}`,
      details: approve
        ? [
            `يُخصم ${what} من إجمالي الطلب ويتغير المبلغ المطلوب.`,
            `السبب: ${d.reason}`,
          ]
        : ["يبقى السعر الثابت كما هو.", `السبب المكتوب: ${d.reason}`],
      confirmLabel: approve ? "اقبل الخصم" : "ارفض الخصم",
    });
    if (!ok) return;
    const error = await run(
      () => decideDiscountAction({ discount_id: d.id, approve }),
      approve ? "قُبل الخصم" : "رُفض الخصم",
    );
    if (error) toast.show({ message: error, tone: "error" });
  }

  return (
    <DetailSection title="طلبات الخصم" id="discounts">
      <ul className="adm-ord-notes">
        {discounts.map((d) => (
          <li key={d.id}>
            <p>
              <Chip tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Chip>{" "}
              <b className="t-data">
                {d.percent != null
                  ? `${d.percent}%`
                  : `${formatSar(d.amount ?? 0)} ر.س`}
              </b>{" "}
              — {d.reason}
            </p>
            <p className="muted">
              {d.requested_by_name ?? "موظف"} · {formatDayTime(d.at)}
              {d.decision_note ? ` · ${d.decision_note}` : ""}
            </p>
            {isLeader && d.status === "open" ? (
              <div className="adm-ord-row-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void decide(d, true)}
                >
                  اقبل الخصم
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void decide(d, false)}
                >
                  ارفض الخصم
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {dialog}
    </DetailSection>
  );
}
