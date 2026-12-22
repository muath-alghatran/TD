/**
 * أخطاء القاعدة بالعربي: كل رسالة ثابتة ترفعها دوال القاعدة (DbErrorMessage) لها نص قصير تعرضه
 * الواجهة، ورموز SQLSTATE وPostgREST العامة نصوصها احتياطاً. وtoDbError يوحّد أخطاء PGlite وPostgREST
 * وأخطاء الشبكة في DbError. آمن لمكوّنات العميل: لا يستورد إلا الأنواع وصنف DbError.
 */
import { DbError } from "./exec/types";
import type { DbErrorMessage } from "./types";

export const DB_ERROR_TEXT: Readonly<Record<DbErrorMessage, string>> = {
  forbidden: "ما عندك صلاحية لهذا الإجراء",
  not_authenticated: "سجّل دخولك أول",
  not_found: "ما لقينا المطلوب",
  rate_limited: "محاولات كثيرة، انتظر شوي وجرّب مرة ثانية",
  stage_mismatch: "حالة الطلب تغيّرت، حدّث الصفحة وجرّب",
  same_stage: "الطلب في هذي المرحلة أصلاً",
  final: "الطلب انتهى ولا تتغير حالته",
  no_rule: "هذي الخطوة غير مسموحة لحالة الطلب",
  use_dedicated_function: "هذي الخطوة لها زرها الخاص",
  not_final: "الطلب لسا ما انتهى",
  invalid_stage: "المرحلة غير صحيحة",
  condition_failed: "شروط هذي الخطوة ما اكتملت",
  reason_required: "اكتب السبب",
  idempotency_key_required: "تعذّر الإرسال، حدّث الصفحة وجرّب مرة ثانية",
  idempotency_conflict: "هذا الطلب أُرسل من قبل ببيانات مختلفة",
  no_customer: "كمّل بياناتك أول",
  customer_blocked: "الطلبات موقوفة لهذا الحساب، تواصل معنا",
  invalid_kind: "نوع الطلب غير صحيح",
  name_required: "اكتب اسمك",
  consent_required: "وافق على رسائل الطلب على واتساب",
  invalid_items: "بنود الطلب غير صحيحة",
  items_required: "أضف بنداً واحداً على الأقل",
  unknown_generation: "جيل السيارة غير معروف",
  services_required: "اختر خدمة واحدة على الأقل",
  unknown_service: "الخدمة غير موجودة",
  problem_text_required: "اكتب المشكلة",
  slot_required: "اختر الموعد",
  invalid_slot: "الموعد غير متاح، اختر موعداً ثانياً",
  slot_full: "الموعد امتلأ، اختر موعداً ثانياً",
  invalid_quantity: "الكمية غير صحيحة",
  item_not_allowed: "هذا البند غير متاح في هذا الطلب",
  unknown_item: "البند غير موجود",
  grade_required: "اختر الجودة",
  grade_not_allowed: "الجودة غير متاحة لهذا البند",
  invalid_item_type: "نوع البند غير صحيح",
  item_unavailable: "القطعة غير متوفرة حالياً",
  fulfillment_required: "اختر طريقة الاستلام",
  invalid_vin: "رقم الهيكل غير صحيح، 17 خانة",
  unknown_media: "الصورة ما وصلت، ارفعها مرة ثانية",
  local_delivery_disabled: "التوصيل داخل حائل غير متاح حالياً",
  delivery_disabled: "التوصيل للمدن غير متاح حالياً",
  city_required: "اختر المدينة",
  city_unknown: "المدينة غير موجودة في القائمة",
  city_inactive: "التوصيل لهذي المدينة غير متاح حالياً",
  empty: "السلة فاضية",
  centre_only: "في الطلب قطعة ما تُشحن: استلمها من المركز أو ركّبها عندنا",
  not_shippable: "في الطلب قطعة ما تُشحن: استلمها من المركز أو ركّبها عندنا",
  carrier_approval: "في الطلب قطعة تنتظر موافقة شركة الشحن: استلمها من المركز أو ركّبها عندنا",
  missing_box: "في الطلب قطعة ما تحدد كرتون شحنها بعد: استلمها من المركز أو ركّبها عندنا",
  unknown_part: "القطعة غير موجودة",
  address_city_mismatch: "العنوان في مدينة غير المختارة",
  unknown_address: "العنوان غير موجود",
  not_delivery: "الطلب ما هو توصيل",
  invalid_payment_type: "نوع المبلغ غير صحيح",
  delivery_requires_full: "طلب التوصيل بالمبلغ كاملاً",
  deposit_disabled: "العربون غير مفعّل",
  origin_required: "اختر مصدر الطلب",
  invalid_reservations: "الحجز من المخزون غير صحيح",
  reservations_need_hail: "الحجز من المخزون لمصدر حائل فقط",
  insufficient_stock: "الكمية المتاحة في مخزون حائل ما تكفي",
  invalid_message: "نص الرسالة غير صحيح",
  not_awaiting_payment: "الطلب ما ينتظر دفع",
  invalid_method: "طريقة الدفع غير صحيحة",
  reference_required: "اكتب رقم العملية",
  cash_not_allowed_for_delivery: "الكاش غير متاح لطلب التوصيل",
  invalid_amount: "المبلغ غير صحيح",
  duplicate_reference: "رقم العملية مسجّل من قبل",
  refund_exceeds_paid: "المبلغ أكبر من المدفوع",
  amount_exceeds_due: "المبلغ أكبر من المتبقي على الطلب",
  not_paid: "الطلب غير مدفوع",
  already_credited: "صدر لهذي الفاتورة إشعار دائن من قبل",
  invalid_price: "السعر غير صحيح",
  invalid_warranty: "مدة الضمان غير صحيحة",
  invalid_available: "التوفر غير صحيح",
  invalid_cost: "التكلفة غير صحيحة",
  invalid_values: "القيم غير صحيحة",
  invalid_rows: "صفوف الملف غير صحيحة",
  not_open: "الطلب ما عاد مفتوحاً",
  invalid_scope: "نطاق السعر غير صحيح",
  no_generation: "السيارة بلا جيل محدد: سعّرها عاماً أو لهذا الطلب",
  amount_or_percent: "اكتب مبلغاً أو نسبة، واحداً منهما فقط",
  shipment_exists: "للطلب شحنة من قبل",
  origin_mismatch: "مصدر الشحنة غير مصدر الطلب",
  unknown_carrier: "شركة الشحن غير موجودة",
  carrier_required: "اختر شركة الشحن أو اكتب اسمها",
  invalid_lane: "مسار الشحن غير صحيح",
  tracking_required: "اكتب رقم التتبع",
  packages_required: "أضف كرتوناً واحداً على الأقل",
  package_weight_required: "اكتب وزن كل كرتون",
  package_photos_required: "الصور الثلاث لكل كرتون إلزامية",
  event_time_required: "اكتب وقت التحديث",
  invalid_source: "مصدر التحديث غير صحيح",
  shipment_transition_not_allowed: "هذا التحديث غير مسموح لحالة الشحنة",
  shipment_final: "الشحنة انتهت ولا تتغير حالتها",
  invalid_check: "بيانات الاستلام غير صحيحة",
  review_unavailable: "رابط التقييم غير متاح أو استُخدم من قبل",
  invalid_review: "التقييم غير صحيح",
  invalid_rating: "اختر تقييماً من 1 إلى 5",
  invalid_type: "النوع غير صحيح",
  return_window_closed: "انتهت مدة الإرجاع",
  installed_electrical_warranty_only: "القطعة الكهربائية بعد تركيبها لها الضمان فقط",
  photos_required: "أضف الصور",
  account_inactive: "الحساب معطّل",
  account_locked: "الحساب مقفل مؤقتاً، جرّب بعد 15 دقيقة",
  staff_account: "هذا حساب موظف، ادخل من لوحة التحكم",
  phone_required: "اكتب رقم الجوال",
  invalid_name: "الاسم غير صحيح",
  leader_only: "هذا الإجراء للقائد فقط",
  last_leader: "لازم يبقى قائد واحد نشط على الأقل",
  permission_not_grantable: "هذي الصلاحية للقائد وحده ولا تُمنح",
  grantee_not_supervisor: "الصلاحيات تُمنح للمشرف فقط",
  city_not_ready: "المدينة تحتاج منطقة رسوم ورمز ناقل وموعد استلام قبل تفعيلها",
  invalid_entry: "البيانات غير صحيحة",
  // إضافات وكلاء اللوحة: كل وكيل يكتب بين علامتيه فقط
  // <admin:orders>
  item_not_active: "حالة البند تغيّرت، حدّث الصفحة وجرّب",
  // </admin:orders>
  // <admin:today>
  // </admin:today>
  // <admin:prices>
  unknown_vehicle: "الموديل غير موجود",
  no_generations: "الموديل بلا أجيال مسجّلة: أضف جيله من الكتالوج أول",
  invalid_tow_bands: "شرائح السطحة غير صحيحة: راجع المفتاح والاسم والكيلومترات",
  tow_bands_overlap: "شرائح السطحة متداخلة: كل شريحة تبدأ من نهاية اللي قبلها",
  // </admin:prices>
  // <admin:excel>
  // </admin:excel>
  // <admin:shipping>
  // (invalid_quantity وinsufficient_stock وinvalid_amount وstage_mismatch وitems_required موجودة أعلاه)
  // </admin:shipping>
  // <admin:catalog>
  // </admin:catalog>
  // <admin:content>
  version_changed: "السياسة تعدّلت بعد ما فتحتها: حدّث الصفحة وراجع النص قبل الاعتماد",
  policy_empty: "ما تنعتمد سياسة بلا نص: اكتب النص أول",
  not_restorable: "هذي النسخة ما تنرجع",
  // </admin:content>
  // <admin:people>
  duplicate_username: "اسم المستخدم مستخدم من قبل، اختر غيره",
  invalid_role: "الدور غير صحيح: مشرف أو مندوب",
  not_supervisor: "المصفوفة للمشرفين فقط",
  cannot_disable_self: "ما تقدر تعطّل حسابك بنفسك",
  leader_mfa_required: "تطبيق التحقق إلزامي للقائد دائماً",
  // </admin:people>
  // <admin:accounting>
  invalid_day: "اليوم غير صحيح: ما يصير يوم قادم",
  closing_approved: "الإغلاق معتمد من القائد ولا يتغير",
  // </admin:accounting>
  // <admin:reports>
  unknown_setting: "إعداد غير معروف",
  // </admin:reports>
  // <site:parts>
  // </site:parts>
  // <site:flows>
  invalid_range: "مدى التواريخ غير صحيح",
  // </site:flows>
  // <site:orders>
  // </site:orders>
};

/** نصوص رموز SQLSTATE وPostgREST العامة، حين لا تكون الرسالة من القائمة */
const CODE_TEXT: Readonly<Record<string, string>> = {
  "42501": DB_ERROR_TEXT.forbidden,
  PT401: DB_ERROR_TEXT.not_authenticated,
  PGRST301: DB_ERROR_TEXT.not_authenticated,
  PGRST303: DB_ERROR_TEXT.not_authenticated,
  PT404: DB_ERROR_TEXT.not_found,
  PGRST116: DB_ERROR_TEXT.not_found,
  PT429: DB_ERROR_TEXT.rate_limited,
  "23505": "القيمة مسجّلة من قبل",
  "23503": "مرتبط ببيانات ثانية ولا يُحذف أو يتغير",
  "23514": "القيم غير صحيحة",
  "22P02": "القيم غير صحيحة",
  "22023": "القيم غير صحيحة",
  NETWORK: "تعذّر الاتصال، جرّب مرة ثانية",
};

export const GENERIC_ERROR_TEXT = "صار خطأ، جرّب مرة ثانية";

export function isDbErrorMessage(message: string): message is DbErrorMessage {
  return Object.prototype.hasOwnProperty.call(DB_ERROR_TEXT, message);
}

interface ErrorLike {
  message?: unknown;
  code?: unknown;
  details?: unknown;
  detail?: unknown;
}

/** يوحّد خطأ PGlite (code وdetail) أو PostgREST (code وdetails) أو الشبكة في DbError */
export function toDbError(error: unknown): DbError {
  if (error instanceof DbError) return error;
  if (error && typeof error === "object") {
    const e = error as ErrorLike;
    const message = typeof e.message === "string" && e.message ? e.message : "unknown_error";
    // postgrest-js لا يرمي عند فشل الاتصال: يرجع خطأ بـcode فارغ ("") ورسالة «TypeError: fetch failed» وتفاصيل
    // هي المكدّس. PostgREST نفسه يرجع دائماً رمزاً (SQLSTATE أو PGRSTxxx)، فالرمز الفارغ فشل نقل لا قاعدة.
    const transport = e.code === "";
    const code = typeof e.code === "string" && e.code ? e.code : error instanceof TypeError || transport ? "NETWORK" : "P0001";
    const details = transport ? null : typeof e.details === "string" ? e.details : typeof e.detail === "string" ? e.detail : null;
    return new DbError(message, code, details);
  }
  return new DbError(typeof error === "string" && error ? error : "unknown_error");
}

/** النص العربي لأي خطأ: رسالة الدالة، ثم رمزه، ثم النص العام */
export function dbErrorText(error: unknown): string {
  const e = toDbError(error);
  const message = String(e.dbMessage);
  if (isDbErrorMessage(message)) return DB_ERROR_TEXT[message];
  return CODE_TEXT[e.code] ?? GENERIC_ERROR_TEXT;
}
