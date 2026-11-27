/**
 * أسماء المراحل وترتيبها، وتحويل الطلب إلى محطات الطريق الست (الطلب، التأكيد، الدفع، التجهيز،
 * التركيب، التسليم) — «جاهز للاستلام» عند محطة التسليم الحالية، و«ملغي» يكسر المحطة الحالية.
 */
import type { StageState } from "@/lib/order-progress";
import type { PaymentType, RequestKind, RequestRow, RequestStage } from "./types";

/** التسلسل بلا «ملغي» */
export const STAGE_ORDER: readonly Exclude<RequestStage, "cancelled">[] = [
  "requested",
  "confirmed",
  "paid",
  "prep",
  "install",
  "ready",
  "delivered",
];

/** ما يراه العميل */
export const CUSTOMER_STAGE_LABEL: Record<RequestStage, string> = {
  requested: "تحت المراجعة",
  confirmed: "معتمد",
  paid: "مدفوع",
  prep: "قيد التجهيز",
  install: "قيد التركيب",
  ready: "جاهز للاستلام",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

/** ما يراه المشرف في اللوحة */
export const ADMIN_STAGE_LABEL: Record<RequestStage, string> = {
  requested: "بانتظار الاعتماد",
  confirmed: "معتمد، بانتظار الدفع",
  paid: "مدفوع",
  prep: "التجهيز",
  install: "التركيب",
  ready: "جاهز للاستلام",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

export const KIND_LABEL: Record<RequestKind, string> = {
  booking: "حجز",
  keys: "مفاتيح",
  part: "قطعة",
  tasfiya: "تصفية",
  tow: "سطحة",
};

export const PAYMENT_TYPE_NAME: Record<PaymentType, string> = {
  full: "المبلغ كامل",
  deposit: "عربون",
  cash: "كاش في المركز",
};

/** المرحلة التالية بأزرار اللوحة بعد الدفع: التجهيز ← التركيب ← جاهز للاستلام ← تم التسليم */
export const WORK_STAGES: readonly RequestStage[] = ["prep", "install", "ready", "delivered"];

export function stageIndex(stage: RequestStage): number {
  return stage === "cancelled" ? -1 : STAGE_ORDER.indexOf(stage);
}

/** الطلب لم يكتمل ولم يُلغَ */
export function isActive(request: Pick<RequestRow, "stage">): boolean {
  return request.stage !== "delivered" && request.stage !== "cancelled";
}

export interface RoadStage {
  key: string;
  short: string;
  label: string;
  state: StageState;
}

const ROAD: { key: string; short: string; label: string }[] = [
  { key: "requested", short: "الطلب", label: "استلمنا طلبك" },
  { key: "confirmed", short: "التأكيد", label: "الاعتماد والمبلغ على واتساب" },
  { key: "paid", short: "الدفع", label: "الدفع" },
  { key: "prep", short: "التجهيز", label: "التجهيز" },
  { key: "install", short: "التركيب", label: "التركيب" },
  { key: "delivered", short: "التسليم", label: "التسليم" },
];

/** موضع كل مرحلة على الطريق: «جاهز للاستلام» عند محطة التسليم */
function roadIndexOf(stage: Exclude<RequestStage, "cancelled">): number {
  if (stage === "ready") return 5;
  return ROAD.findIndex((s) => s.key === stage);
}

export interface RequestProgress {
  stages: RoadStage[];
  currentIndex: number;
  delivered: boolean;
  cancelled: boolean;
}

/**
 * محطات الطريق لطلب: الدرع عند محطة مرحلته الحالية، وما قبلها منجز مصمت، وما بعدها متقطع.
 * «تحت المراجعة» = محطة الطلب، و«معتمد» = محطة التأكيد، و«جاهز للاستلام» = محطة التسليم
 * قبل اكتمالها. الملغي يكسر المحطة التي كان عندها.
 */
export function requestProgress(request: Pick<RequestRow, "stage" | "history">): RequestProgress {
  if (request.stage === "cancelled") {
    const reached = [...request.history].reverse().find((e) => e.stage !== "cancelled")?.stage ?? "requested";
    const at = roadIndexOf(reached as Exclude<RequestStage, "cancelled">);
    return {
      stages: ROAD.map((s, i) => ({ ...s, state: i < at ? "done" : i === at ? "failed" : "next" })),
      currentIndex: at,
      delivered: false,
      cancelled: true,
    };
  }
  if (request.stage === "delivered") {
    return { stages: ROAD.map((s) => ({ ...s, state: "done" })), currentIndex: ROAD.length - 1, delivered: true, cancelled: false };
  }
  const current = roadIndexOf(request.stage);
  return {
    stages: ROAD.map((s, i) => ({
      ...s,
      label: i === current ? CUSTOMER_STAGE_LABEL[request.stage] : s.label,
      state: i < current ? "done" : i === current ? "current" : "next",
    })),
    currentIndex: current,
    delivered: false,
    cancelled: false,
  };
}
