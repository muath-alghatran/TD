/**
 * السجل الزمني للطلب (برومت v3.0 §5.3: «سجل زمني لكل حدث بفاعله»): يحوّل صفوف request_events
 * وrequest_notes وnotifications إلى أحداث بصيغة فعل وفاعل. دوال صافية.
 */
import { isShipmentStatus, SHIPMENT_STATUS_LABELS, STAFF_STAGE_LABELS } from "@/lib/domain/transitions";
import { ORDER_MESSAGE_NAMES, type OrderMessageKey } from "./templates";
import type { RequestStage } from "@/lib/domain/types";
import { formatSar } from "@/lib/money";

export interface TimelineSourceEvent {
  id: number | string;
  type:
    | "stage"
    | "payment"
    | "note"
    | "notification"
    | "shipment"
    | "price"
    | "discount"
    | "edit";
  from_stage: string | null;
  to_stage: string | null;
  data: unknown;
  actor_type: "customer" | "staff" | "system";
  actor_id: string | null;
  at: string;
  late?: boolean;
}

export interface OrderTimelineEvent {
  id: string;
  at: string;
  title: string;
  actor: { name: string; role: string | null } | null;
  detail: string | null;
  tone: "default" | "live" | "muted";
}

const PAYMENT_METHODS: Readonly<Record<string, string>> = {
  cash: "كاش",
  manual_link: "رابط يدوي",
  moyasar: "ميسّر",
};

function stageName(stage: string | null): string {
  return stage && stage in STAFF_STAGE_LABELS
    ? STAFF_STAGE_LABELS[stage as RequestStage]
    : (stage ?? "");
}

function record(data: unknown): Record<string, unknown> {
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {};
}

function money(value: unknown): string | null {
  return typeof value === "number" ? `${formatSar(value)} ر.س` : null;
}

/** عنوان الحدث وتفصيله */
export function describeEvent(
  event: Pick<
    TimelineSourceEvent,
    "type" | "from_stage" | "to_stage" | "data" | "late"
  >,
): { title: string; detail: string | null; tone: OrderTimelineEvent["tone"] } {
  const d = record(event.data);
  switch (event.type) {
    case "stage": {
      if (event.from_stage === null && event.to_stage === "requested")
        return { title: "وصل الطلب", detail: null, tone: "live" };
      const reason = typeof d.reason === "string" && d.reason ? d.reason : null;
      if (event.to_stage === "cancelled")
        return { title: "أُلغي الطلب", detail: reason, tone: "default" };
      return {
        title: `صارت المرحلة «${stageName(event.to_stage)}»`,
        detail: reason,
        tone: "default",
      };
    }
    case "payment": {
      if (d.expired === true)
        return { title: "انتهت مهلة الدفع", detail: null, tone: "default" };
      if (d.link_sent === true)
        return {
          title: "سُجّل إرسال رابط الدفع وبدأت مهلته",
          detail: null,
          tone: "default",
        };
      if (typeof d.invoice_id === "string")
        return {
          title:
            `صدرت الفاتورة ${typeof d.number === "number" ? d.number : ""}`.trim(),
          detail: null,
          tone: "default",
        };
      if (typeof d.credit_note_id === "string")
        return {
          title: "صدر إشعار دائن",
          detail: typeof d.reason === "string" ? d.reason : null,
          tone: "default",
        };
      const refund = typeof d.refund_id === "string";
      const method =
        typeof d.method === "string"
          ? (PAYMENT_METHODS[d.method] ?? d.method)
          : null;
      const amount = money(d.amount);
      const ref =
        typeof d.reference === "string" && d.reference
          ? `المرجع ${d.reference}`
          : typeof d.reason === "string"
            ? d.reason
            : null;
      return {
        title:
          `${refund ? "استرداد" : "تأكيد دفع"} ${amount ?? ""}${method ? ` (${method})` : ""}`.trim(),
        detail: ref,
        tone: "default",
      };
    }
    case "note":
      return {
        title: "أُضيفت ملاحظة داخلية",
        detail: typeof d.body === "string" ? d.body : null,
        tone: "default",
      };
    case "notification":
      return {
        title: "فُتحت رسالة واتساب للعميل",
        detail: typeof d.template_key === "string" ? (ORDER_MESSAGE_NAMES[d.template_key as OrderMessageKey] ?? d.template_key) : null,
        tone: "muted",
      };
    case "shipment":
      return {
        title: "تحديث شحنة",
        detail: typeof d.status === "string" ? (isShipmentStatus(d.status) ? SHIPMENT_STATUS_LABELS[d.status] : d.status) : null,
        tone: "default",
      };
    case "price":
      return { title: "تسعير بند", detail: null, tone: "default" };
    case "discount": {
      const pct =
        typeof d.percent === "number" ? `${d.percent}%` : money(d.amount);
      const decided =
        typeof d.status === "string"
          ? d.status === "approved"
            ? "قُبل"
            : d.status === "rejected"
              ? "رُفض"
              : null
          : null;
      return {
        title: decided ? `${decided} طلب الخصم` : "طلب خصم",
        detail: pct,
        tone: "default",
      };
    }
    case "edit": {
      if (typeof d.return_id === "string") {
        const receipt = typeof d.receipt_number === "string" ? d.receipt_number : null;
        const status = typeof d.return_status === "string" ? d.return_status : null;
        const title =
          status === "approved"
            ? "وافقنا على الإرجاع"
            : status === "rejected"
              ? "رُفض الإرجاع"
              : status === "refunded"
                ? `استرداد الإرجاع ${money(d.amount) ?? ""}`.trim()
                : status === "closed"
                  ? "أُغلق الإرجاع بلا استرداد"
                  : "طلب إرجاع من العميل";
        return { title, detail: receipt ? `إيصال ${receipt}` : null, tone: "default" };
      }
      if (typeof d.added_items === "number")
        return {
          title: `أُضيفت ${d.added_items} بنود للطلب`,
          detail: null,
          tone: "default",
        };
      if (typeof d.table === "string" && d.table === "request_items")
        return { title: "عُدّل بند في الطلب", detail: null, tone: "default" };
      if (typeof d.rescheduled === "string")
        return {
          title: "أُجّل الموعد",
          detail: d.rescheduled,
          tone: "default",
        };
      return { title: "تعديل على الطلب", detail: null, tone: "default" };
    }
  }
}

/** الفاعل بحسب نوعه، والموظف باسمه إن عُرف */
export function actorOf(
  event: Pick<TimelineSourceEvent, "actor_type" | "actor_id">,
  staffNames: ReadonlyMap<string, string>,
): OrderTimelineEvent["actor"] {
  if (event.actor_type === "customer") return { name: "العميل", role: null };
  if (event.actor_type === "system") return null;
  return {
    name: (event.actor_id ? staffNames.get(event.actor_id) : null) ?? "موظف",
    role: "موظف",
  };
}

export function toTimeline(
  events: readonly TimelineSourceEvent[],
  staffNames: ReadonlyMap<string, string>,
): OrderTimelineEvent[] {
  return events.map((e) => {
    const { title, detail, tone } = describeEvent(e);
    return {
      id: `e${e.id}`,
      at: e.at,
      title: e.late ? `${title} (متأخر)` : title,
      actor: actorOf(e, staffNames),
      detail,
      tone,
    };
  });
}
