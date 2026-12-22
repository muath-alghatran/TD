/**
 * محطات الطريق الست لبطاقة الطلب النشط في الرئيسية، من مرحلة الطلب في القاعدة: الطلب، التأكيد، الدفع،
 * التجهيز، التركيب، التسليم. «بانتظار بيانات منك» عند محطة الطلب، و«جاهز للاستلام» و«مع شركة الشحن»
 * عند محطة التسليم قبل اكتمالها. اسم المحطة الحالية يأخذ نص المرحلة كما يراه العميل.
 */
import type { RoadStop } from "@/components/orders/RoadTrack";
import { CUSTOMER_STAGE_LABELS } from "@/lib/domain/transitions";
import type { RequestStage } from "@/lib/db/types";

const ROAD: readonly { key: string; short: string; label: string }[] = [
  { key: "requested", short: "الطلب", label: "استلمنا طلبك" },
  { key: "confirmed", short: "التأكيد", label: "الاعتماد والمبلغ على واتساب" },
  { key: "paid", short: "الدفع", label: "الدفع" },
  { key: "prep", short: "التجهيز", label: "التجهيز" },
  { key: "install", short: "التركيب", label: "التركيب" },
  { key: "delivered", short: "التسليم", label: "التسليم" },
];

const INDEX: Partial<Record<RequestStage, number>> = {
  requested: 0,
  awaiting_data: 0,
  confirmed: 1,
  paid: 2,
  prep: 3,
  install: 4,
  ready: 5,
  shipped: 5,
  delivered: 5,
};

export interface HomeProgress {
  stages: RoadStop[];
  currentIndex: number;
  delivered: boolean;
}

export function homeProgress(stage: RequestStage): HomeProgress {
  const current = INDEX[stage] ?? 0;
  const delivered = stage === "delivered";
  return {
    stages: ROAD.map((s, i) => ({
      key: s.key,
      short: s.short,
      label: i === current && !delivered ? CUSTOMER_STAGE_LABELS[stage] : s.label,
      state: delivered || i < current ? "done" : i === current ? "current" : "next",
    })),
    currentIndex: current,
    delivered,
  };
}
