/**
 * انتقالات مرحلة الطلب وحالة الشحنة (خطة v3.0 القسمان 6 و7، والملحق ب 7.1 و7.2).
 * TRANSITIONS صفوف جدول stage_transitions حرفياً، ودالة القاعدة transition_request ونسختها هنا
 * canTransition تمر بهما اللوحة والموقع: لا «شُحن» بلا دفع ومطابقة مسجّلة.
 */
import { GRANTABLE_PERMISSIONS, type GrantablePermission } from "./permissions";
import type { Fulfillment, Instant, PaymentStatus, PaymentType, RequestItemStatus, RequestKind, RequestStage } from "./types";
import { toMs } from "./working-hours";

/** الشروط المسماة في الجدول */
export type TransitionCondition =
  | "priced"
  | "paid"
  | "paid_or_cash"
  | "matched"
  | "shipment"
  | "ship"
  | "not_ship"
  | "onsite"
  | "unpaid"
  | "data_complete";

/** «customer» = دالة الموقع بجلسة العميل نفسه على طلبه، والباقي صلاحية موظف */
export type TransitionPermission = "customer" | Extract<GrantablePermission, "approve" | "confirm_payment" | "ship" | "cancel">;

/** صف جدول stage_transitions (kind null = كل الأنواع) */
export interface StageTransitionRow {
  kind: RequestKind | null;
  from_stage: RequestStage;
  to_stage: RequestStage;
  permission: TransitionPermission;
  requires: readonly TransitionCondition[];
}

/** سطر من جدول الخطة القسم 6 كما كُتب: مراحل المصدر، والهدف، ومن يملكه، والشروط، والأنواع */
export interface TransitionTableLine {
  from: readonly RequestStage[];
  to: RequestStage;
  by: readonly TransitionPermission[];
  requires: readonly TransitionCondition[];
  /** شروط إضافية على العميل وحده: «customer (إذا unpaid)» */
  customer_requires?: readonly TransitionCondition[];
  /** null = الكل */
  kinds: readonly RequestKind[] | null;
}

const ONSITE_KINDS: readonly RequestKind[] = ["booking", "keys", "tasfiya", "part"];

/** جدول الانتقالات المشترك (الخطة القسم 6) سطراً بسطر */
export const TRANSITION_TABLE: readonly TransitionTableLine[] = [
  { from: ["requested"], to: "awaiting_data", by: ["approve"], requires: [], kinds: ["part"] },
  // العميل يستأنف طلبه بعد أن يصل ما طُلب منه (data_complete)، والمشرف يستأنفه بقراره
  { from: ["awaiting_data"], to: "requested", by: ["customer", "approve"], requires: [], customer_requires: ["data_complete"], kinds: ["part"] },
  { from: ["requested"], to: "confirmed", by: ["approve"], requires: ["priced"], kinds: null },
  { from: ["confirmed"], to: "paid", by: ["confirm_payment"], requires: [], kinds: null },
  { from: ["confirmed"], to: "prep", by: ["approve"], requires: ["paid_or_cash", "not_ship"], kinds: null },
  { from: ["paid"], to: "prep", by: ["approve"], requires: [], kinds: null },
  { from: ["prep"], to: "install", by: ["approve"], requires: ["onsite"], kinds: ONSITE_KINDS },
  { from: ["install"], to: "ready", by: ["approve"], requires: [], kinds: ONSITE_KINDS },
  { from: ["prep"], to: "ready", by: ["approve"], requires: ["not_ship"], kinds: null },
  { from: ["prep"], to: "shipped", by: ["ship"], requires: ["paid", "matched", "shipment", "ship"], kinds: ["part"] },
  { from: ["ready"], to: "delivered", by: ["approve"], requires: ["paid_or_cash"], kinds: null },
  { from: ["shipped"], to: "delivered", by: ["ship"], requires: [], kinds: ["part"] },
  {
    from: ["requested", "awaiting_data", "confirmed"],
    to: "cancelled",
    by: ["customer", "cancel"],
    requires: [],
    customer_requires: ["unpaid"],
    kinds: null,
  },
  { from: ["paid", "prep", "install", "ready", "shipped"], to: "cancelled", by: ["cancel"], requires: [], kinds: null },
];

function expand(table: readonly TransitionTableLine[]): StageTransitionRow[] {
  const rows: StageTransitionRow[] = [];
  for (const line of table) {
    for (const from of line.from) {
      for (const kind of line.kinds ?? [null]) {
        for (const permission of line.by) {
          const extra = permission === "customer" ? (line.customer_requires ?? []) : [];
          rows.push({ kind, from_stage: from, to_stage: line.to, permission, requires: [...line.requires, ...extra] });
        }
      }
    }
  }
  return rows;
}

/** صفوف stage_transitions: صف لكل (نوع، مصدر، هدف، صلاحية) — 30 صفاً */
export const TRANSITIONS: readonly StageTransitionRow[] = expand(TRANSITION_TABLE);

/** نهائيتان: لا انتقال منهما إلا يدوياً للقائد عبر دالة مستقلة تُسجَّل في النشاط */
export const FINAL_STAGES: readonly RequestStage[] = ["delivered", "cancelled"];

/** بند الطلب كما يلزم الشروط */
export interface TransitionItem {
  item_type: string;
  status?: RequestItemStatus | string | null;
  unit_price: number | null;
  matched_at?: Instant | null;
}

/** ما يلزم من الطلب لفحص الشروط */
export interface TransitionRequestFacts {
  payment_status: PaymentStatus;
  payment_type?: PaymentType | null;
  fulfillment?: Fulfillment | null;
  items?: readonly TransitionItem[] | null;
  /** للطلب شحنة عميل مسجّلة */
  has_customer_shipment?: boolean | null;
  /** ما طُلب من العميل في «بانتظار بيانات منك» (رقم الهيكل أو الاستمارة، والعنوان) وصل كله */
  data_complete?: boolean | null;
}

function activeItems(request: TransitionRequestFacts): readonly TransitionItem[] {
  return (request.items ?? []).filter((i) => (i.status ?? "active") === "active");
}

/** هل الشرط المسمى متحقق؟ */
export function conditionMet(condition: TransitionCondition, kind: RequestKind, request: TransitionRequestFacts): boolean {
  switch (condition) {
    case "priced":
      return activeItems(request).every((i) => i.unit_price !== null && i.unit_price !== undefined);
    case "paid":
      return request.payment_status === "paid";
    case "paid_or_cash":
      return request.payment_status === "paid" || request.payment_type === "cash";
    case "matched":
      return activeItems(request).every((i) => i.item_type !== "part" || i.matched_at != null);
    case "shipment":
      return request.has_customer_shipment === true;
    case "ship":
      return request.fulfillment === "ship";
    case "not_ship":
      return request.fulfillment !== "ship";
    case "onsite":
      return kind === "booking" || kind === "keys" || kind === "tasfiya" || (kind === "part" && request.fulfillment === "fit");
    case "unpaid":
      // لم يصل مبلغ: «انتهت مهلة الدفع» قبل الدفع كغير المدفوع، فيلغي العميل بنفسه
      return request.payment_status === "unpaid" || request.payment_status === "expired";
    case "data_complete":
      return request.data_complete === true;
  }
}

export type TransitionRefusal = "same_stage" | "final" | "no_rule" | "permission" | "condition";

export interface TransitionResult {
  ok: boolean;
  reason: TransitionRefusal | null;
  /** أول شرط لم يتحقق في قاعدة يملكها الفاعل */
  condition: TransitionCondition | null;
  /** القاعدة التي سمحت بالانتقال */
  rule: StageTransitionRow | null;
  /** نص الرفض للواجهة، أو null */
  message: string | null;
}

export const TRANSITION_REFUSAL_TEXT: Readonly<Record<Exclude<TransitionRefusal, "condition">, string>> = {
  same_stage: "الطلب في هذه المرحلة أصلاً.",
  final: "الطلب مكتمل أو ملغي، ولا تتغير مرحلته من هنا.",
  no_rule: "هذا الانتقال غير مسموح لهذا الطلب.",
  permission: "ما عندك صلاحية لهذا الإجراء.",
};

export const TRANSITION_CONDITION_TEXT: Readonly<Record<TransitionCondition, string>> = {
  priced: "فيه بند بلا سعر، ينتظر تسعير القائد.",
  paid: "الطلب غير مدفوع.",
  paid_or_cash: "الطلب غير مدفوع وليس كاشاً في المركز.",
  matched: "فيه قطعة ما تمت مطابقتها.",
  shipment: "ما فيه شحنة مسجّلة للطلب.",
  ship: "الطلب ليس توصيلاً.",
  not_ship: "طلب التوصيل يمر بالشحن.",
  onsite: "الطلب ما فيه عمل في المركز.",
  unpaid: "الطلب مدفوع، والإلغاء بعد الدفع من المركز.",
  data_complete: "البيانات المطلوبة ما اكتملت.",
};

/** «all» = كل صلاحيات الموظفين (القائد)، ولا تشمل «customer» */
export type TransitionPerms = Iterable<string> | "all";

export interface TransitionInput {
  kind: RequestKind;
  from: RequestStage;
  to: RequestStage;
  perms: TransitionPerms;
  request: TransitionRequestFacts;
}

const STAFF_TRANSITION_PERMS: ReadonlySet<string> = new Set(GRANTABLE_PERMISSIONS);

function permSet(perms: TransitionPerms): ReadonlySet<string> {
  return perms === "all" ? STAFF_TRANSITION_PERMS : new Set(perms);
}

function refuse(reason: TransitionRefusal, condition: TransitionCondition | null = null): TransitionResult {
  const message = reason === "condition" ? (condition ? TRANSITION_CONDITION_TEXT[condition] : null) : TRANSITION_REFUSAL_TEXT[reason];
  return { ok: false, reason, condition, rule: null, message };
}

/** القواعد التي تخص نوع الطلب ومصدره وهدفه */
export function transitionRules(kind: RequestKind, from: RequestStage, to: RequestStage): StageTransitionRow[] {
  return TRANSITIONS.filter((r) => (r.kind === null || r.kind === kind) && r.from_stage === from && r.to_stage === to);
}

/**
 * هل يُسمح بالانتقال؟ يكفي صف واحد يملك الفاعل صلاحيته وتتحقق كل شروطه. الرفض بالترتيب: نفس
 * المرحلة، ثم المرحلة النهائية، ثم لا قاعدة، ثم الصلاحية، ثم أول شرط ناقص.
 */
export function canTransition(input: TransitionInput): TransitionResult {
  const { kind, from, to, request } = input;
  if (from === to) return refuse("same_stage");
  if (FINAL_STAGES.includes(from)) return refuse("final");
  const rules = transitionRules(kind, from, to);
  if (rules.length === 0) return refuse("no_rule");
  const perms = permSet(input.perms);
  const owned = rules.filter((r) => perms.has(r.permission));
  if (owned.length === 0) return refuse("permission");
  let firstFailed: TransitionCondition | null = null;
  for (const rule of owned) {
    const failed = rule.requires.find((c) => !conditionMet(c, kind, request));
    if (failed === undefined) return { ok: true, reason: null, condition: null, rule, message: null };
    firstFailed ??= failed;
  }
  return refuse("condition", firstFailed);
}

/** المراحل المسموحة الآن لهذا الفاعل — لأزرار الإجراءات حسب المرحلة */
export function nextStages(input: Omit<TransitionInput, "to">): RequestStage[] {
  const targets = [...new Set(TRANSITIONS.filter((r) => r.from_stage === input.from && (r.kind === null || r.kind === input.kind)).map((r) => r.to_stage))];
  return targets.filter((to) => canTransition({ ...input, to }).ok);
}

/** ما يراه العميل */
export const CUSTOMER_STAGE_LABELS: Readonly<Record<RequestStage, string>> = {
  requested: "تحت المراجعة",
  awaiting_data: "بانتظار بيانات منك",
  confirmed: "معتمد",
  paid: "مدفوع",
  prep: "قيد التجهيز",
  install: "قيد التركيب",
  ready: "جاهز للاستلام",
  shipped: "مع شركة الشحن",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

/** ما يراه المشرف */
export const STAFF_STAGE_LABELS: Readonly<Record<RequestStage, string>> = {
  requested: "بانتظار الاعتماد",
  awaiting_data: "بانتظار بيانات العميل",
  confirmed: "معتمد، بانتظار الدفع",
  paid: "مدفوع",
  prep: "التجهيز",
  install: "التركيب",
  ready: "جاهز للاستلام",
  shipped: "شُحن",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

export const PAYMENT_STATUS_LABELS: Readonly<Record<PaymentStatus, string>> = {
  unpaid: "غير مدفوع",
  paid: "مدفوع",
  refunded: "مسترد",
  partially_refunded: "مسترد جزئياً",
  expired: "انتهت مهلة الدفع",
};

/* ───────────── حالة الشحنة (الخطة القسم 7) ───────────── */

export const SHIPMENT_STATUSES = [
  "created",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "at_pickup_point",
  "delivered",
  "failed",
  "returned",
  "lost",
] as const;

export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

/** الانتقالات المسموحة لكل حالة. المحاولة الثانية بعد «تعذّر التسليم» مقبولة */
export const SHIPMENT_TRANSITIONS: Readonly<Record<ShipmentStatus, readonly ShipmentStatus[]>> = {
  created: ["picked_up", "in_transit", "failed", "lost"],
  picked_up: ["in_transit", "out_for_delivery", "failed", "lost"],
  in_transit: ["out_for_delivery", "at_pickup_point", "failed", "returned", "lost"],
  out_for_delivery: ["delivered", "failed", "at_pickup_point"],
  at_pickup_point: ["delivered", "returned"],
  failed: ["out_for_delivery", "in_transit", "returned"],
  delivered: [],
  returned: [],
  lost: [],
};

/** نهائية: تتغير يدوياً بصلاحية فقط */
export const FINAL_SHIPMENT_STATUSES: readonly ShipmentStatus[] = ["delivered", "returned", "lost"];

export const SHIPMENT_STATUS_LABELS: Readonly<Record<ShipmentStatus, string>> = {
  created: "بانتظار استلام الناقل",
  picked_up: "استلمها الناقل",
  in_transit: "في الطريق",
  out_for_delivery: "خرجت للتوصيل",
  at_pickup_point: "في نقطة الاستلام",
  delivered: "سُلّمت",
  failed: "تعذّر التسليم",
  returned: "رجعت للمصدر",
  lost: "مفقودة",
};

export function isShipmentStatus(value: unknown): value is ShipmentStatus {
  return typeof value === "string" && (SHIPMENT_STATUSES as readonly string[]).includes(value);
}

export function canShipmentTransition(from: ShipmentStatus, to: ShipmentStatus): boolean {
  return SHIPMENT_TRANSITIONS[from].includes(to);
}

/** حالة الناقل الخام ← حالتنا من جدول ربطه (carriers.status_map)، أو null للمجهولة */
export function mapCarrierStatus(raw: string | null | undefined, statusMap: Readonly<Record<string, string>> | null | undefined): ShipmentStatus | null {
  if (raw == null) return null;
  const map = statusMap ?? {};
  const exact = map[raw];
  if (isShipmentStatus(exact)) return exact;
  const wanted = raw.trim().toLowerCase();
  for (const [key, value] of Object.entries(map)) {
    if (key.trim().toLowerCase() === wanted && isShipmentStatus(value)) return value;
  }
  return isShipmentStatus(raw) ? raw : null;
}

export interface ShipmentState {
  status: ShipmentStatus;
  /** وقت الناقل للحدث الذي وضع الحالة الحالية، أو null قبل أي حدث */
  status_at: Instant | null;
}

export interface ShipmentEventInput {
  /** وقت الحدث عند الناقل */
  at: Instant;
  /** حالتنا بعد الربط، أو null/نص مجهول فيُحفظ خاماً */
  status: string | null;
}

export type ShipmentEventAlert = "unknown_status" | "not_allowed" | "final";

export interface ShipmentEventOutcome {
  status: ShipmentStatus;
  /** ISO لوقت الحالة بعد الحدث */
  status_at: string | null;
  changed: boolean;
  /** الحدث أقدم من آخر حالة مسجّلة: يُحفظ بـlate=true ولا يغيّرها */
  late: boolean;
  /** ما يحتاج تنبيهاً: حالة مجهولة، أو انتقال غير مسموح، أو حالة نهائية */
  alert: ShipmentEventAlert | null;
}

/**
 * أثر حدث شحنة على حالتها. الأقدم من آخر حالة متأخر لا يغيّرها، والمجهول يُحفظ خاماً وينبّه،
 * والانتقال غير المسموح ينبّه ولا يغيّر. manual_override للتغيير اليدوي بصلاحية (ومنه تغيير النهائية).
 */
export function applyShipmentEvent(current: ShipmentState, event: ShipmentEventInput, options: { manual_override?: boolean } = {}): ShipmentEventOutcome {
  const eventMs = toMs(event.at);
  const statusAt = current.status_at == null ? null : new Date(toMs(current.status_at)).toISOString();
  const late = statusAt !== null && eventMs < toMs(statusAt);
  const keep = (alert: ShipmentEventAlert | null): ShipmentEventOutcome => ({ status: current.status, status_at: statusAt, changed: false, late, alert });

  if (!isShipmentStatus(event.status)) return keep("unknown_status");
  if (late) return keep(null);
  if (event.status === current.status) return keep(null);
  const next = event.status;
  if (!options.manual_override) {
    if (FINAL_SHIPMENT_STATUSES.includes(current.status)) return keep("final");
    if (!canShipmentTransition(current.status, next)) return keep("not_allowed");
  }
  return { status: next, status_at: new Date(eventMs).toISOString(), changed: true, late: false, alert: null };
}
