"use client";

import { useMemo, useState } from "react";
import { deliverOrderAction } from "@/lib/actions/admin/orders";
import {
  buildKashfiya,
  kashfiyaToForm,
  needsKashfiya,
  type KashfiyaForm,
} from "@/lib/admin/orders/kashfiya";
import type { KashfiyaJson } from "@/lib/db/types";
import { ActionDialog } from "./ActionDialog";
import { KashfiyaFields } from "./KashfiyaFields";
import type { KashfiyaConfig, OrderCore } from "./types";
import { useRun } from "./use-run";

/**
 * «سلّم»: لما عُمل في المركز تُعبَّأ الكشفية بجزأيها وتُحفظ في الطلب ثم تتولد وثيقة الصيانة برقم TD-K-
 * ورابط التحقق. القطعة المشحونة أو المستلمة: تسليم بلا كشفية، والفاتورة فيها الضمان.
 */
export function DeliverDialog({
  open,
  onClose,
  order,
  config,
  saved,
  documentApplies,
}: {
  open: boolean;
  onClose: () => void;
  order: OrderCore;
  config: KashfiyaConfig;
  saved: KashfiyaJson | null;
  documentApplies: boolean;
}) {
  const run = useRun();
  const needs = needsKashfiya(config);
  const [form, setForm] = useState<KashfiyaForm>(() => kashfiyaToForm(saved));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const preview = useMemo(
    () => (needs ? buildKashfiya(form, config) : { kashfiya: {}, issues: [] }),
    [form, config, needs],
  );

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      wide
      title={`سلّم الطلب ${order.code}`}
      confirmLabel={documentApplies ? "سلّم وأصدر وثيقة الصيانة" : "سلّم الطلب"}
      disabled={needs && preview.issues.length > 0}
      details={[
        documentApplies
          ? "تُحفظ الكشفية في الطلب وتصدر وثيقة الصيانة برقم TD-K- ورابط تحقق يظهر في الصفحة."
          : "يصير الطلب «تم التسليم» والفاتورة فيها ضمان كل بند.",
        "يظهر التسليم للعميل في «طلباتي».",
        order.payment_status === "paid" || order.payment_type === "cash"
          ? "الدفع مسجّل."
          : "الطلب غير مدفوع: التسليم يحتاج دفعاً مؤكداً أو كاشاً في المركز.",
      ]}
      onConfirm={async () => {
        setErrors({});
        const error = await run(
          async () => {
            const result = await deliverOrderAction({
              request_id: order.id,
              expected: order.stage,
              kashfiya: needs ? form : undefined,
            });
            if (!result.ok && result.issues)
              setErrors(
                Object.fromEntries(
                  result.issues.map((i) => [i.path, i.message]),
                ),
              );
            return result;
          },
          documentApplies ? "تم التسليم وصدرت وثيقة الصيانة" : "تم التسليم",
        );
        return error;
      }}
    >
      {needs ? (
        <KashfiyaFields
          form={form}
          onChange={setForm}
          config={config}
          errors={errors}
        />
      ) : null}
    </ActionDialog>
  );
}
