"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { ActionDialog } from "@/components/admin/orders/ActionDialog";
import { issueCreditNoteAction, revokeInvoiceTokenAction } from "@/lib/actions/admin/accounting";
import { bluetoothPrintSupported, printViaBluetooth } from "@/lib/print/bluetooth";
import { receiptLines, type ReceiptInvoice } from "@/lib/print/receipt";
import type { ReceiptPaper } from "@/lib/print/receipt";
import { invoiceNumberText, invoiceTitle, sar } from "./model";
import { useRun } from "./use-run";

const noopSubscribe = () => () => {};

/**
 * أزرار صفحة الفاتورة للموظف (برومت v3.0 §5.8، والملحق ب 5.5): نسخ الرابط العام، والطباعة بالبلوتوث (تظهر
 * فقط حين يدعمها المتصفح: كروم على أندرويد والكمبيوتر، والآيباد يطبع بنافذة الطباعة وAirPrint من الأزرار
 * فوق)، والإشعار الدائن بسبب مكتوب (بصلاحية الاسترداد)، وإبطال الرابط العام وإصدار رابط جديد.
 */
export function InvoiceActions({
  invoice,
  invoiceId,
  pageUrl,
  canCredit,
  canRevoke,
  credited,
}: {
  invoice: ReceiptInvoice & { id: string };
  invoiceId: string;
  pageUrl: string;
  canCredit: boolean;
  canRevoke: boolean;
  credited: boolean;
}) {
  const run = useRun();
  const router = useRouter();
  const toast = useToast();
  const btSupported = useSyncExternalStore(noopSubscribe, bluetoothPrintSupported, () => false);
  const [paper, setPaper] = useState<ReceiptPaper>("80");
  const [btBusy, setBtBusy] = useState(false);
  const [creditOpen, setCreditOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [revokeOpen, setRevokeOpen] = useState(false);
  const title = invoiceTitle(invoice);
  const number = invoiceNumberText(invoice);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      toast.show({ message: "نسخت رابط الفاتورة العام", tone: "success" });
    } catch {
      toast.show({ message: "ما قدرت أنسخ. حدد الرابط من «افتح الصفحة العامة» وانسخه.", tone: "error" });
    }
  }

  async function printBluetooth() {
    setBtBusy(true);
    try {
      // الرسم والترميز يُحمَّلان عند الطلب: لا يدخلان حزمة الصفحة لمن لا يطبع بالبلوتوث
      const [{ drawReceipt }, { buildPrintJob, toMonochrome }] = await Promise.all([import("@/lib/print/receipt-canvas"), import("@/lib/print/escpos")]);
      if (document.fonts?.ready) await document.fonts.ready;
      const image = drawReceipt(receiptLines(invoice, pageUrl), paper);
      const job = buildPrintJob(toMonochrome(image.data, image.width, image.height));
      const name = await printViaBluetooth(job);
      toast.show({ message: `أُرسل الإيصال إلى ${name}`, tone: "success" });
    } catch (error) {
      toast.show({ message: error instanceof Error && /[\u0600-\u06FF]/.test(error.message) ? error.message : "ما انطبع الإيصال. جرّب «اطبع إيصال 80 مم».", tone: "error" });
    } finally {
      setBtBusy(false);
    }
  }

  const reasonOk = reason.trim().length >= 3;
  return (
    <section className="card acc-inv-actions" aria-label="إجراءات الفاتورة">
      <div className="acc-inv-row">
        <a className="btn btn-secondary" href={pageUrl} target="_blank" rel="noopener noreferrer">
          <AdminIcon name="externalLink" size={18} />
          افتح الصفحة العامة
        </a>
        <button type="button" className="btn btn-secondary" onClick={() => void copyLink()}>
          <AdminIcon name="copy" size={18} />
          انسخ الرابط
        </button>
        {canRevoke ? (
          <button type="button" className="btn btn-secondary" onClick={() => setRevokeOpen(true)}>
            <AdminIcon name="rotateCcw" size={18} />
            أبطل الرابط وأصدر جديداً
          </button>
        ) : null}
        {canCredit && invoice.kind === "invoice" && !credited ? (
          <button type="button" className="btn btn-secondary" onClick={() => setCreditOpen(true)}>
            <AdminIcon name="receipt" size={18} />
            ألغِ بإشعار دائن
          </button>
        ) : null}
      </div>
      {btSupported ? (
        <div className="acc-inv-row acc-bt" role="group" aria-label="الطباعة بالبلوتوث">
          <label className="acc-bt-paper">
            <span className="label">عرض الورق</span>
            <select className="input" value={paper} onChange={(e) => setPaper(e.target.value as ReceiptPaper)}>
              <option value="80">80 مم</option>
              <option value="58">58 مم</option>
            </select>
          </label>
          <button type="button" className="btn btn-primary" onClick={() => void printBluetooth()} disabled={btBusy} aria-busy={btBusy || undefined}>
            <AdminIcon name="printer" size={18} />
            {btBusy ? "يرسل للطابعة…" : "اطبع بالبلوتوث على طابعة الإيصالات"}
          </button>
          <p className="hint">يرسم الإيصال صورة فيطبع العربي على أي طابعة حرارية تدعم ESC/POS. تختار الطابعة من نافذة المتصفح.</p>
        </div>
      ) : null}

      <ActionDialog
        open={creditOpen}
        onClose={() => setCreditOpen(false)}
        title={`إلغاء الفاتورة ${number} بإشعار دائن`}
        details={[
          `يصدر إشعار دائن برقم من عدّاد الإشعارات بمبلغ ${sar(invoice.total)} ونوع الفاتورة نفسه (${title})`,
          "الفاتورة الأصلية تبقى في السجل ولا تُحذف، وتظهر عليها «أُلغيت بإشعار دائن»",
          "الطلب يرجع بلا فاتورة سارية، وتقدر تصدر له فاتورة جديدة بعدين",
          "هذا الإجراء ما يسترد المبلغ: الاسترداد يتم من الطلب",
        ]}
        confirmLabel="أصدر الإشعار الدائن"
        tone="danger"
        acknowledge="فهمت أن الإشعار الدائن نهائي ولا يُحذف"
        disabled={!reasonOk}
        onConfirm={() =>
          run(
            () => issueCreditNoteAction({ invoice_id: invoiceId, reason }),
            `صدر إشعار دائن للفاتورة ${number}`,
            () => {
              setReason("");
              router.refresh();
            },
          )
        }
      >
        <Field label="سبب الإلغاء" hint="يُحفظ في سجل الطلب (من 3 أحرف إلى 300)" required>
          {(p) => <textarea {...p} className="textarea" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus />}
        </Field>
      </ActionDialog>

      <ConfirmDialog
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        title={`إبطال الرابط العام للفاتورة ${number}`}
        details={[
          "الرابط الحالي (وأي رمز QR مطبوع منه) يتوقف فوراً ويظهر لمن يفتحه «الفاتورة غير موجودة»",
          "يُصدر رابط جديد للفاتورة نفسها، وتشاركه مع العميل من جديد",
          "رقم الفاتورة ومبالغها وQR هيئة الزكاة ما تتغير",
        ]}
        confirmLabel="أبطل الرابط وأصدر جديداً"
        onConfirm={() => run(() => revokeInvoiceTokenAction({ invoice_id: invoiceId }), "أُبطل الرابط وصدر رابط جديد")}
      />
    </section>
  );
}
