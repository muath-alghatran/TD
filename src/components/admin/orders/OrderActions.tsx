"use client";

import Link from "next/link";
import { useState } from "react";
import { documentApplies } from "@/lib/admin/orders/actions";
import type { OrderActionKey } from "@/lib/admin/orders/actions";
import { ApproveDialog } from "./ApproveDialog";
import { DeliverDialog } from "./DeliverDialog";
import {
  AddItemsDialog,
  DiscountDialog,
  InvoiceDialog,
  RequestDataDialog,
  RescheduleDialog,
  StageDialog,
} from "./MiscDialogs";
import { CancelDialog, ConfirmPaymentDialog, RefundDialog } from "./PayDialogs";
import type { OrderActionsProps } from "./types";

/**
 * أزرار شريط الإجراءات حسب المرحلة والصلاحية (تُحسب في الخادم بـavailableActions): الأساسي واحد، وكل
 * إجراء مالي أو نهائي يفتح نافذة تقول بالضبط وش يصير. «اشحن» رابط لإنشاء الشحنة بالطلب.
 */
export function OrderActions({
  order,
  actions,
  approve,
  kashfiya,
  savedKashfiya,
  shipHref,
}: OrderActionsProps) {
  const [open, setOpen] = useState<OrderActionKey | null>(null);
  const close = () => setOpen(null);
  const docApplies = documentApplies(order.kind, order.fulfillment);

  return (
    <>
      {actions.map((a) => {
        if (a.key === "ship") {
          return a.enabled && shipHref ? (
            <Link
              key={a.key}
              href={shipHref}
              className={`btn ${a.primary ? "btn-primary" : "btn-secondary"}`}
            >
              {a.label}
            </Link>
          ) : (
            <button
              key={a.key}
              type="button"
              className="btn btn-secondary"
              disabled
              title={a.reason ?? undefined}
            >
              {a.label}
            </button>
          );
        }
        return (
          <button
            key={a.key}
            type="button"
            className={`btn ${a.primary ? "btn-primary" : "btn-secondary"}`}
            disabled={!a.enabled}
            title={a.reason ?? undefined}
            onClick={() => setOpen(a.key)}
          >
            {a.label}
          </button>
        );
      })}

      {open === "approve" ? (
        <ApproveDialog open onClose={close} order={order} ctx={approve} />
      ) : null}
      {open === "request_data" ? (
        <RequestDataDialog open onClose={close} order={order} />
      ) : null}
      {open === "request_discount" ? (
        <DiscountDialog open onClose={close} order={order} />
      ) : null}
      {open === "confirm_payment" ? (
        <ConfirmPaymentDialog open onClose={close} order={order} />
      ) : null}
      {open === "refund" ? (
        <RefundDialog open onClose={close} order={order} />
      ) : null}
      {open === "cancel" ? (
        <CancelDialog open onClose={close} order={order} />
      ) : null}
      {open === "issue_invoice" ? (
        <InvoiceDialog open onClose={close} order={order} />
      ) : null}
      {open === "reschedule" ? (
        <RescheduleDialog
          open
          onClose={close}
          order={order}
          rules={approve.slot_rules}
        />
      ) : null}
      {open === "add_items" ? (
        <AddItemsDialog open onClose={close} order={order} />
      ) : null}
      {open === "prep" ? (
        <StageDialog
          open
          onClose={close}
          order={order}
          to="prep"
          title="جهّز الطلب"
          confirmLabel="ابدأ التجهيز"
          details={[
            "يصير الطلب «التجهيز» ويدخل طابور العمل.",
            order.fulfillment === "ship"
              ? "بعد التجهيز تطابق القطع وتنشئ الشحنة."
              : "بعد التجهيز يمر للتركيب أو الاستلام.",
          ]}
          message="بدأ تجهيز الطلب"
        />
      ) : null}
      {open === "install" ? (
        <StageDialog
          open
          onClose={close}
          order={order}
          to="install"
          title="ابدأ تركيب"
          confirmLabel="ابدأ التركيب"
          details={["يصير الطلب «التركيب» ويظهر العمل في المركز للعميل."]}
          message="بدأ التركيب"
        />
      ) : null}
      {open === "ready" ? (
        <StageDialog
          open
          onClose={close}
          order={order}
          to="ready"
          title="جاهز للاستلام"
          confirmLabel="اجعل الطلب جاهزاً"
          details={[
            "يصير الطلب «جاهز للاستلام» ويظهر للعميل في «طلباتي».",
            "تتجهز لك رسالة «جاهز» للعميل.",
          ]}
          message="الطلب جاهز للاستلام"
        />
      ) : null}
      {open === "deliver" ? (
        <DeliverDialog
          open
          onClose={close}
          order={order}
          config={kashfiya}
          saved={savedKashfiya}
          documentApplies={docApplies}
        />
      ) : null}
    </>
  );
}
