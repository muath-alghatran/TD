"use client";

import Link from "next/link";
import { clearAttentionAction } from "@/lib/actions/admin/shipping";
import type { AttentionRow } from "@/lib/db/admin/shipping";
import { Chip } from "../kit/Chip";
import { useConfirm } from "../kit/ConfirmDialog";
import { EmptyState } from "../kit/EmptyState";
import { formatDayTime } from "../kit/time";
import { useAdminHref } from "../shell/AdminHref";
import { attentionReason } from "./labels";
import { useRun } from "./use-run";

/**
 * «تحتاج تدخل»: كل بطاقة تقول وش صار، وش الخطوة التالية، وروابط الطلب والشحنة. «تم التدخل» يمسح العلامة
 * بعد أن تعيد الشحن أو تسترد من صفحة الطلب. كرتون ناقص من اثنين يبقى هنا والطلب مفتوح.
 */
export function AttentionList({ rows }: { rows: AttentionRow[] }) {
  const href = useAdminHref();
  const { run, pending } = useRun();
  const { confirm, dialog } = useConfirm();

  if (rows.length === 0) {
    return (
      <EmptyState icon="check" title="ما فيه شيء يحتاج تدخل">
        تظهر هنا الشحنة اللي تعذّر تسليمها أو رجعت أو ضاعت، والطلب اللي سجّل فيه العميل «وصلت ناقصة أو تالفة».
      </EmptyState>
    );
  }

  async function clear(row: AttentionRow) {
    const ok = await confirm({
      title: `تم التدخل في ${row.order_code}؟`,
      details: ["تُمسح علامة «تحتاج تدخل» من الطلب.", "ما يتغير شيء في حالة الطلب أو الشحنة أو المبالغ."],
      confirmLabel: "تم التدخل، امسح العلامة",
    });
    if (ok) run(() => clearAttentionAction({ order: row.order_code }), "مسحنا العلامة");
  }

  return (
    <>
      <ul className="adm-sh-attn" aria-label="طلبات تحتاج تدخل">
        {rows.map((r) => {
          const info = attentionReason(r.reason);
          return (
            <li key={r.order_id} className="card adm-sh-attn-item">
              <div className="adm-sh-attn-top">
                <Link className="adm-sh-queue-title num" href={href(`/orders/${r.order_code}`)}>
                  {r.order_code}
                </Link>
                <Chip tone="spec">{info.title}</Chip>
              </div>
              <p className="adm-cell-sub">{r.customer_name} · {formatDayTime(r.updated_at)}</p>
              {r.expected != null && r.received != null && r.reason.startsWith("arrival_") ? (
                <p>
                  وصل <span className="num">{r.received}</span> من <span className="num">{r.expected}</span> كراتين
                </p>
              ) : null}
              <p>{info.next}</p>
              <div className="adm-sh-attn-actions">
                <Link className="btn btn-secondary" href={href(`/orders/${r.order_code}`)}>
                  افتح الطلب
                </Link>
                {r.shipment_id ? (
                  <Link className="btn btn-secondary" href={href(`/shipping/${r.shipment_id}`)}>
                    افتح الشحنة
                  </Link>
                ) : null}
                <button type="button" className="btn btn-primary" onClick={() => clear(r)} disabled={pending}>
                  تم التدخل
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {dialog}
    </>
  );
}
