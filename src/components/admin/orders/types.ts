/**
 * أشكال تعبر من صفحة الطلب (الخادم) إلى مكوّنات الإجراءات (المتصفح). كائنات بسيطة بلا تكلفة ولا هامش.
 */
import type { OrderActionState } from "@/lib/admin/orders/actions";
import type { DetailItem } from "@/lib/db/admin/orders";
import type {
  PaymentType,
  RequestKind,
  RequestStage,
  Fulfillment,
  PaymentStatus,
} from "@/lib/domain/types";

export interface SlotRules {
  closed_weekdays: number[];
  periods: { name: string; slots: string[] }[];
  /** مجموعة الخدمة ← حد الموعد الواحد (slot_capacity) */
  capacity: Partial<Record<string, number>>;
  min_lead_days: number;
}

export interface ApproveContext {
  deposit_percent: number | null;
  origins: { id: string; name: string }[];
  suppliers: {
    code: string;
    name: string;
    return_terms: string | null;
    warranty_terms: string | null;
  }[];
  slot_rules: SlotRules;
  /** يحتاج الاعتماد موعداً: ما يُعمل في المركز */
  needs_slot: boolean;
  /** مجموعة خدمة الطلب لسعة المواعيد */
  service_groups: ("alignment" | "electrical")[];
}

export interface OrderCore {
  id: string;
  code: string;
  kind: RequestKind;
  stage: RequestStage;
  payment_status: PaymentStatus;
  payment_type: PaymentType | null;
  fulfillment: Fulfillment | null;
  total: number | null;
  amount: number | null;
  paid_net: number;
  slot_date: string | null;
  slot_time: string | null;
  approved_date: string | null;
  approved_time: string | null;
  items: DetailItem[];
}

export interface KashfiyaConfig {
  electrical: boolean;
  alignment: boolean;
}

export interface OrderActionsProps {
  order: OrderCore;
  actions: OrderActionState[];
  approve: ApproveContext;
  kashfiya: KashfiyaConfig;
  /** كشفية محفوظة سابقاً لإعادة فتحها */
  savedKashfiya: import("@/lib/db/types").KashfiyaJson | null;
  /** للقائد فقط: لا استرداد ولا خصم بلا صلاحية */
  isLeader: boolean;
  shipHref: string | null;
}
