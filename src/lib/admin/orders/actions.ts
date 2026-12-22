/**
 * الإجراءات المتاحة على الطلب حسب مرحلته وصلاحيات المستخدم (برومت v3.0 §5.3): تُحسب هنا مرة واحدة
 * بالدالة المشتركة canTransition (src/lib/domain/transitions.ts) فتتفق الواجهة مع دالة القاعدة، والواجهة
 * تُخفي ما ليس لصاحب الجلسة (الاسترداد خصوصاً) والقاعدة هي الحماية الفعلية. دوال صافية.
 */
import { canTransition, type TransitionItem } from "@/lib/domain/transitions";
import type {
  Fulfillment,
  PaymentStatus,
  PaymentType,
  RequestKind,
  RequestStage,
} from "@/lib/domain/types";

export type OrderActionKey =
  | "approve"
  | "request_data"
  | "request_discount"
  | "confirm_payment"
  | "prep"
  | "install"
  | "ready"
  | "ship"
  | "deliver"
  | "cancel"
  | "refund"
  | "issue_invoice"
  | "reschedule"
  | "add_items";

export interface OrderActionFacts {
  kind: RequestKind;
  stage: RequestStage;
  payment_status: PaymentStatus;
  payment_type: PaymentType | null;
  fulfillment: Fulfillment | null;
  /** فيه بند أو رسم شحن بلا سعر */
  has_unpriced: boolean;
  /** البنود النشطة للشروط (priced وmatched) */
  items: readonly TransitionItem[];
  has_customer_shipment: boolean;
  has_invoice: boolean;
  /** صافي المدفوع أكبر من صفر (يصح استرداده) */
  has_paid_amount: boolean;
}

export type OrderPerms = Iterable<string> | "all";

export interface OrderActionState {
  key: OrderActionKey;
  /** الزر يقول ما يحدث بالضبط */
  label: string;
  enabled: boolean;
  /** سبب التعطيل بنص عربي */
  reason: string | null;
  /** الإجراء الأساسي في الشريط (واحد فقط) */
  primary: boolean;
}

function has(perms: OrderPerms, key: string): boolean {
  return perms === "all" ? true : new Set(perms).has(key);
}

function stageAction(
  facts: OrderActionFacts,
  perms: OrderPerms,
  to: RequestStage,
  key: OrderActionKey,
  label: string,
): OrderActionState | null {
  const result = canTransition({
    kind: facts.kind,
    from: facts.stage,
    to,
    perms: perms === "all" ? "all" : [...perms],
    request: {
      payment_status: facts.payment_status,
      payment_type: facts.payment_type,
      fulfillment: facts.fulfillment,
      items: facts.items,
      has_customer_shipment: facts.has_customer_shipment,
    },
  });
  // لا قاعدة أو لا صلاحية: الزر لا يظهر. الشرط الناقص: يظهر معطلاً بسببه
  if (
    !result.ok &&
    (result.reason === "no_rule" ||
      result.reason === "permission" ||
      result.reason === "final" ||
      result.reason === "same_stage")
  )
    return null;
  return {
    key,
    label,
    enabled: result.ok,
    reason: result.message,
    primary: false,
  };
}

/** الإجراءات الظاهرة بترتيبها، والأول الممكن منها هو الأساسي */
export function availableActions(
  facts: OrderActionFacts,
  perms: OrderPerms,
): OrderActionState[] {
  const out: OrderActionState[] = [];
  const push = (a: OrderActionState | null) => {
    if (a) out.push(a);
  };
  const open = facts.stage !== "delivered" && facts.stage !== "cancelled";

  if (facts.stage === "requested" && has(perms, "approve")) {
    out.push({
      key: "approve",
      label: "اعتمد الطلب",
      enabled: !facts.has_unpriced,
      reason: facts.has_unpriced
        ? "فيه بند ينتظر تسعير القائد، ما يتعتمد قبل ما يُسعَّر."
        : null,
      primary: false,
    });
    if (facts.kind === "part")
      out.push({
        key: "request_data",
        label: "اطلب بيانات من العميل",
        enabled: true,
        reason: null,
        primary: false,
      });
  }
  if (
    facts.stage === "confirmed" &&
    has(perms, "confirm_payment") &&
    facts.payment_status !== "paid"
  ) {
    out.push({
      key: "confirm_payment",
      label: "أكّد الدفع",
      enabled: true,
      reason: null,
      primary: false,
    });
  }
  push(stageAction(facts, perms, "prep", "prep", "جهّز الطلب"));
  push(stageAction(facts, perms, "install", "install", "ابدأ التركيب"));
  push(stageAction(facts, perms, "ready", "ready", "جاهز للاستلام"));
  if (
    facts.kind === "part" &&
    facts.fulfillment === "ship" &&
    facts.stage === "prep" &&
    has(perms, "ship")
  ) {
    const gate = canTransition({
      kind: facts.kind,
      from: "prep",
      to: "shipped",
      perms: perms === "all" ? "all" : [...perms],
      request: {
        payment_status: facts.payment_status,
        payment_type: facts.payment_type,
        fulfillment: facts.fulfillment,
        items: facts.items,
        has_customer_shipment: true,
      },
    });
    out.push({
      key: "ship",
      label: "اشحن الطلب",
      enabled: gate.ok,
      reason: gate.message,
      primary: false,
    });
  }
  push(stageAction(facts, perms, "delivered", "deliver", "سلّم الطلب"));
  if (
    open &&
    facts.payment_status !== "paid" &&
    has(perms, "approve") &&
    facts.stage !== "shipped"
  ) {
    out.push({
      key: "request_discount",
      label: "اطلب خصماً من القائد",
      enabled:
        facts.payment_status === "unpaid" || facts.payment_status === "expired",
      reason: null,
      primary: false,
    });
  }
  if (
    open &&
    has(perms, "approve") &&
    facts.stage !== "shipped" &&
    facts.kind === "booking"
  ) {
    out.push({
      key: "add_items",
      label: "أضف بنود الإصلاح",
      enabled: true,
      reason: null,
      primary: false,
    });
  }
  if (
    open &&
    has(perms, "approve") &&
    (facts.kind === "booking" ||
      facts.kind === "keys" ||
      facts.kind === "tasfiya") &&
    facts.stage !== "install"
  ) {
    out.push({
      key: "reschedule",
      label: "أجّل الموعد",
      enabled: true,
      reason: null,
      primary: false,
    });
  }
  if (open && has(perms, "cancel")) {
    out.push({
      key: "cancel",
      label: "ألغِ الطلب",
      enabled: true,
      reason: null,
      primary: false,
    });
  }
  // الاسترداد: بصلاحيته فقط، فلا يظهر لمن لا يملكها
  if (has(perms, "refund") && facts.has_paid_amount) {
    out.push({
      key: "refund",
      label: "استرد مبلغاً",
      enabled: true,
      reason: null,
      primary: false,
    });
  }
  if (
    (has(perms, "confirm_payment") || has(perms, "approve")) &&
    !facts.has_invoice &&
    (facts.payment_status === "paid" ||
      facts.payment_status === "partially_refunded")
  ) {
    out.push({
      key: "issue_invoice",
      label: "أصدر الفاتورة",
      enabled: true,
      reason: null,
      primary: false,
    });
  }

  const primaryOrder: OrderActionKey[] = [
    "approve",
    "confirm_payment",
    "prep",
    "install",
    "ready",
    "ship",
    "deliver",
  ];
  const first = primaryOrder
    .map((k) => out.find((a) => a.key === k && a.enabled))
    .find((a) => a !== undefined);
  if (first) first.primary = true;
  return out;
}

/** ما يُعمل في المركز (القرار 12): الكشفية والوثيقة عند التسليم */
export function isOnsiteWork(
  kind: RequestKind,
  fulfillment: Fulfillment | null,
): boolean {
  return (
    kind === "booking" ||
    kind === "keys" ||
    kind === "tasfiya" ||
    (kind === "part" && fulfillment === "fit")
  );
}

/** وثيقة الصيانة لكل مسلَّم عُمل في المركز عدا السطحة، والمشحون والمستلم بفاتورة فيها الضمان بلا وثيقة */
export function documentApplies(
  kind: RequestKind,
  fulfillment: Fulfillment | null,
): boolean {
  return kind !== "tow" && isOnsiteWork(kind, fulfillment);
}
