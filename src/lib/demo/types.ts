/**
 * أنواع المخزن التجريبي — بنفس شكل جداول Supabase القادمة (أعمدة snake_case، والمبالغ بالهللة،
 * والأوقات ISO). حين تُربط القاعدة يبقى هذا الشكل والصفحات كما هي.
 */

export type RequestKind = "booking" | "keys" | "part" | "tasfiya" | "tow";

/**
 * مراحل المسار الحالية: الطلب ← التأكيد ← الدفع ← التجهيز ← التركيب ← (جاهز للاستلام) ← التسليم،
 * و«ملغي» خارج التسلسل. العميل يرى الطلب «تحت المراجعة» والتأكيد «معتمد».
 */
export type RequestStage = "requested" | "confirmed" | "paid" | "prep" | "install" | "ready" | "delivered" | "cancelled";

export type PaymentType = "full" | "deposit" | "cash";

/** من أكد الدفع: محاكاة ميسّر، أو المشرف استلم الكاش */
export type PaymentConfirmation = "moyasar" | "cash";

export type DemoRole = "manager" | "supervisor";

export interface RequestDetail {
  label: string;
  value: string;
}

export interface StageEvent {
  stage: RequestStage;
  at: string;
  by: "customer" | DemoRole;
}

/**
 * صف الجدول الفرعي request_services: خدمة واحدة من خدمات طلب الحجز، بترتيب اختيار العميل.
 * عمود request_id في الجدول القادم يقابله هنا مكان الصف: داخل طلبه نفسه في المخزن التجريبي.
 */
export interface RequestServiceRow {
  /** slug الخدمة من جدول services، أو null لخيار «أخرى» */
  service_slug: string | null;
  /** الاسم كما اختاره العميل — «بطارية»، و«أخرى» لخيار أخرى */
  label: string;
  /** ترتيب الاختيار من 1 */
  sort: number;
}

/** جدول requests */
export interface RequestRow {
  id: string;
  /** رمز قصير للمراسلة — «TD-24817» */
  code: string;
  kind: RequestKind;
  stage: RequestStage;

  customer_name: string;
  /** 05xxxxxxxx */
  customer_phone: string;

  /** معرّف السيارة في كراجي إن جاءت منه */
  vehicle_id: string | null;
  /** من src/data/vehicles.ts، أو null لسيارة «أخرى» */
  vehicle_slug: string | null;
  /** «تويوتا كامري 2022» */
  vehicle_label: string;
  /** من src/data/vehicle-generations.ts إن عُرف الجيل — غائب في الطلبات الأقدم */
  vehicle_generation_id?: string | null;

  /** slug أول خدمة مختارة (أو «other» إذا كانت «أخرى» الأولى)، أو نوع القطعة، أو عرض التصفية، أو معرّف طقم المفاتيح */
  service_key: string;
  /** العنوان المختصر كما يظهر للعميل والمشرف وفي قوالب الرسائل */
  service_label: string;
  /**
   * خدمات طلب الحجز كلها (الجدول الفرعي request_services). غائب في الطلبات المحفوظة قبل v2.1 وفي
   * غير الحجز: تُقرأ خدمة واحدة من service_key وservice_label عبر requestServices (src/lib/request-services.ts).
   */
  services?: RequestServiceRow[];
  /** المشكلة كما كتبها العميل مع «أخرى» (عمود problem_text) — null أو غائب بلا «أخرى» */
  problem_text?: string | null;

  /** الموعد الذي طلبه العميل — «2026-12-01» و«09:30» */
  slot_date: string | null;
  slot_time: string | null;
  notes: string;
  /** تفاصيل منظمة: نوع المفتاح، طريقة الاستلام، الجودة، الموقع… */
  details: RequestDetail[];

  /* — الاعتماد من اللوحة — */
  approved_date: string | null;
  approved_time: string | null;
  /** بالهللة */
  amount: number | null;
  payment_type: PaymentType | null;
  payment_confirmation: PaymentConfirmation | null;

  /** وعد القطعة بالأيام من الدفع (طلبات القطع) — العدّاد يبدأ من paid_at */
  promise_days_min: number | null;
  promise_days_max: number | null;

  created_at: string;
  updated_at: string;
  approved_at: string | null;
  paid_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  history: StageEvent[];
}

/** ما يرسله النموذج — الباقي يملؤه المخزن */
export type NewRequest = Pick<
  RequestRow,
  | "kind"
  | "customer_name"
  | "customer_phone"
  | "vehicle_id"
  | "vehicle_slug"
  | "vehicle_label"
  | "service_key"
  | "service_label"
  | "slot_date"
  | "slot_time"
  | "notes"
  | "details"
> &
  Partial<Pick<RequestRow, "promise_days_min" | "promise_days_max" | "vehicle_generation_id" | "services" | "problem_text">>;

/** جدول users (عميل الموقع) */
export interface DemoUser {
  name: string;
  /** 05xxxxxxxx */
  phone: string;
  signed_in_at: string;
}

/** جدول price_overrides: مفتاح السعر ← المبلغ بالهللة */
export type PriceOverrides = Record<string, number>;
