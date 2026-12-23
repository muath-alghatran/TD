"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { setCustomerBlockedAction } from "@/lib/actions/admin/customers";

/**
 * حظر العميل بسبب وبصلاحية الاعتماد (برومت v3.0 §5.7). الحظر يوقف طلباته الجديدة ولا يمس القائمة منها،
 * وفكّه يرجعه. كلاهما بتأكيد يقول ما يحدث بالضبط، ويُسجَّل باسم الموظف في سجل النشاط.
 */
export function CustomerBlock({
  customerId,
  customerName,
  blocked,
  blockedReason,
  allowed,
}: {
  customerId: string;
  customerName: string;
  blocked: boolean;
  blockedReason: string | null;
  /** صلاحية الاعتماد: بدونها الزر مقفول بسبب مكتوب */
  allowed: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  if (!allowed) {
    return <p className="adm-ppl-sub">الحظر وفكّه بصلاحية «الاعتماد»، وما هي عندك. اطلبها من القائد.</p>;
  }

  async function run(): Promise<string | null> {
    const res = await setCustomerBlockedAction({ customer_id: customerId, blocked: !blocked, reason: blocked ? null : reason });
    if (!res.ok) return res.error;
    toast.show({ message: blocked ? `انفكّ حظر ${customerName}` : `انحظر ${customerName}`, tone: "success" });
    setReason("");
    router.refresh();
    return null;
  }

  return (
    <>
      {blocked ? (
        <p className="adm-ppl-sub">سبب الحظر: {blockedReason ?? "—"}</p>
      ) : (
        <Field label="سبب الحظر" hint="يُكتب في السجل، ويراه كل مشرف" required>
          {(p) => <input {...p} className="input" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="مثلاً: طلبات وهمية متكررة" />}
        </Field>
      )}
      <button type="button" className={`btn ${blocked ? "btn-secondary" : "btn-primary"}`} onClick={() => setOpen(true)} disabled={!blocked && reason.trim().length < 3}>
        {blocked ? "فكّ الحظر" : "احظر العميل"}
      </button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={blocked ? `فكّ حظر ${customerName}` : `حظر ${customerName}`}
        tone={blocked ? "default" : "danger"}
        acknowledge={blocked ? undefined : "فهمت أن العميل ما يقدر يرسل طلبات جديدة حتى أفكّ الحظر"}
        details={
          blocked
            ? ["يقدر العميل يرسل طلبات جديدة من الموقع", "يُسجَّل فكّ الحظر باسمك"]
            : [`سبب الحظر: ${reason.trim()}`, "ما يقدر العميل يرسل طلبات جديدة من الموقع", "طلباته الحالية تبقى كما هي", "يُسجَّل الحظر وسببه باسمك"]
        }
        confirmLabel={blocked ? "فكّ الحظر" : "احظر العميل"}
        onConfirm={run}
      />
    </>
  );
}
