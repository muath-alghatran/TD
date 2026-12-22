/**
 * أنواع قاعدة البيانات (supabase/migrations): صف لكل جدول بأسماء أعمدته كما هي، ومدخلات ومخرجات
 * دوال RPC. قسم الجداول مولَّد من المخطط نفسه بالأمر `npx tsx scripts/db/build-types.ts` (يطبق
 * الترحيلات على PGlite ويقرأ الأعمدة والقيود)، واختبار src/lib/db/sql/types.test.ts يكشف القديم.
 * الباقي مكتوب يدوياً تحت القسم المولَّد.
 *
 * المبالغ بالهللة أعداداً صحيحة، والأوقات نص ISO، والتاريخ «YYYY-MM-DD»، والساعة «HH:MM».
 */

import type { PromiseSettings } from "@/lib/promise-engine";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/* <generated:tables> — لا تعدّل هذا القسم يدوياً */

/** جدول activity_log */
export interface ActivityLogRow {
  id: number;
  actor_id: string | null;
  actor_type: "staff" | "customer" | "system";
  action: string;
  entity: string;
  entity_id: string | null;
  before: Json | null;
  after: Json | null;
  ip: string | null;
  at: string;
}

/** جدول addresses */
export interface AddressesRow {
  id: string;
  customer_id: string;
  recipient_name: string;
  recipient_phone: string;
  city_id: string;
  district: string | null;
  street: string | null;
  short_address: string | null;
  building_number: string | null;
  additional_number: string | null;
  postal_code: string | null;
  notes: string | null;
  lat: number | null;
  lng: number | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

/** جدول agent_task_costs */
export interface AgentTaskCostsRow {
  agent_task_id: string;
  purchase_cost: number | null;
  supplier_invoice_media_id: string | null;
  updated_at: string;
  updated_by: string | null;
}

/** جدول agent_tasks */
export interface AgentTasksRow {
  id: string;
  request_id: string | null;
  request_item_id: string | null;
  agent_id: string | null;
  supplier_code: string | null;
  part_number: string | null;
  grade: string | null;
  quantity: number;
  status: "open" | "awaiting_reply" | "priced" | "purchased" | "packed" | "handed_over" | "cancelled";
  brand: string | null;
  photo_media_ids: string[];
  due_at: string | null;
  created_at: string;
  updated_at: string;
}

/** جدول arrival_checks */
export interface ArrivalChecksRow {
  id: string;
  request_id: string;
  cartons_received: number;
  cartons_expected: number;
  ok: boolean;
  note: string | null;
  actor_type: "customer" | "staff";
  at: string;
}

/** جدول booking_periods */
export interface BookingPeriodsRow {
  key: string;
  name: string;
  from: string;
  to: string;
  slots: string[];
  sort: number;
  updated_at: string;
}

/** جدول booking_rules */
export interface BookingRulesRow {
  id: number;
  closed_weekdays: number[];
  week_starts_on: number;
  window_months: number;
  min_lead_days: number;
  updated_at: string;
}

/** جدول carrier_claims */
export interface CarrierClaimsRow {
  id: string;
  shipment_id: string;
  return_id: string | null;
  kind: "damage" | "loss";
  status: "open" | "accepted" | "partial" | "rejected" | "closed";
  claimed_amount: number | null;
  recovered_amount: number | null;
  deadline_at: string | null;
  note: string | null;
  opened_by: string | null;
  opened_at: string;
  updated_at: string;
}

/** جدول carrier_pickups */
export interface CarrierPickupsRow {
  carrier_id: string;
  origin_id: string;
  pickup_time: string;
  handover: "pickup" | "dropoff";
  updated_at: string;
}

/** جدول carriers */
export interface CarriersRow {
  id: string;
  name: string;
  kind: "platform" | "direct" | "freight" | "local";
  active: boolean;
  volumetric_divisor: number | null;
  tracking_url_template: string | null;
  status_map: Json;
  card: Json;
  updated_at: string;
}

/** جدول carts */
export interface CartsRow {
  customer_id: string;
  items: CartItem[];
  updated_at: string;
}

/** جدول cash_closings */
export interface CashClosingsRow {
  id: string;
  staff_id: string;
  day: string;
  counted: number;
  system: number;
  status: "submitted" | "approved";
  approved_by: string | null;
  note: string | null;
  at: string;
}

/** جدول cities */
export interface CitiesRow {
  id: string;
  name_ar: string;
  name_en: string | null;
  region: string | null;
  kind: "city" | "governorate";
  is_remote: boolean;
  trust_factor: number | null;
  fee_zone_id: string | null;
  carrier_codes: Record<string, string>;
  delivery_method: Record<string, "door" | "branch" | "freight_office">;
  active: boolean;
  sort: number;
  updated_at: string;
}

/** جدول city_lanes */
export interface CityLanesRow {
  city_id: string;
  origin_id: string;
  ship_days_min: number | null;
  ship_days_max: number | null;
  updated_at: string;
}

/** جدول content_versions */
export interface ContentVersionsRow {
  id: number;
  table_name: string;
  row_key: string;
  before: Json | null;
  after: Json | null;
  actor: string | null;
  at: string;
}

/** جدول customer_notes */
export interface CustomerNotesRow {
  id: string;
  customer_id: string;
  body: string;
  author: string | null;
  created_at: string;
}

/** جدول customer_vehicles */
export interface CustomerVehiclesRow {
  id: string;
  customer_id: string;
  vehicle_slug: string | null;
  generation_id: string | null;
  year: number | null;
  label: string;
  vin: string | null;
  plate: Json | null;
  nickname: string | null;
  created_at: string;
}

/** جدول customers */
export interface CustomersRow {
  id: string;
  phone: string;
  name: string | null;
  blocked: boolean;
  blocked_reason: string | null;
  order_messages_consent_at: string | null;
  order_messages_consent_text: string | null;
  marketing_consent: boolean;
  marketing_consent_at: string | null;
  created_at: string;
  updated_at: string;
}

/** جدول dash_lights */
export interface DashLightsRow {
  id: string;
  name: string;
  color: "red" | "yellow";
  meaning: string;
  action: string;
  service_slug: string | null;
  sort: number;
  updated_at: string;
}

/** جدول demand_gap */
export interface DemandGapRow {
  id: string;
  oem_number: string;
  part_name: string;
  make: string;
  model: string;
  year: number | null;
  city_name: string;
  search_text: string | null;
  reason: "no_result" | "unavailable" | "removed_item" | "out_of_scope" | "other";
  customer_id: string | null;
  vehicle: Json | null;
  query: string | null;
  request_id: string | null;
  created_at: string;
}

/** جدول diagram_zones */
export interface DiagramZonesRow {
  id: string;
  n: number;
  layer: string;
  name: string;
  parts: string[];
  booking_service: string | null;
  updated_at: string;
}

/** جدول discount_requests */
export interface DiscountRequestsRow {
  id: string;
  request_id: string;
  amount: number | null;
  percent: number | null;
  reason: string;
  status: "open" | "approved" | "rejected";
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  at: string;
}

/** جدول faq */
export interface FaqRow {
  id: string;
  scopes: string[];
  q: string;
  a: string;
  sort: number;
  updated_at: string;
}

/** جدول fee_zones */
export interface FeeZonesRow {
  id: string;
  name: string;
  sort: number;
  updated_at: string;
}

/** جدول grades */
export interface GradesRow {
  key: string;
  name: string;
  sort: number;
  updated_at: string;
}

/** جدول inventory */
export interface InventoryRow {
  id: string;
  sku: string;
  part_key: string | null;
  grade: string | null;
  name: string;
  supplier_code: string | null;
  qty_hail: number;
  qty_reserved: number;
  qty_agent: number | null;
  available: boolean;
  updated_at: string;
}

/** جدول inventory_costs */
export interface InventoryCostsRow {
  inventory_id: string;
  cost: number;
  updated_at: string;
  updated_by: string | null;
}

/** جدول inventory_moves */
export interface InventoryMovesRow {
  id: string;
  inventory_id: string;
  qty: number;
  reason: "reserve" | "release" | "commit" | "restock_receive" | "return_restock" | "adjust";
  request_id: string | null;
  request_item_id: string | null;
  shipment_id: string | null;
  at: string;
  actor: string | null;
}

/** جدول invoice_counters */
export interface InvoiceCountersRow {
  scope: string;
  last_value: number;
}

/** جدول invoices */
export interface InvoicesRow {
  id: string;
  number: number;
  kind: "invoice" | "credit_note";
  original_invoice_id: string | null;
  type: "simplified_tax" | "sales";
  is_trial: boolean;
  request_id: string;
  token: string;
  token_revoked_at: string | null;
  issued_at: string;
  lines: InvoiceLine[];
  subtotal: number;
  vat_amount: number;
  total: number;
  seller: InvoiceSeller;
  buyer: InvoiceBuyer;
  qr_payload: string | null;
  issued_by: string | null;
}

/** جدول key_sets */
export interface KeySetsRow {
  id: string;
  generation_id: string;
  key_type: "smart" | "remote";
  name: string;
  image_url: string | null;
  price: number | null;
  warranty_months: number | null;
  published: boolean;
  sort: number;
  updated_at: string;
}

/** جدول maintenance_documents */
export interface MaintenanceDocumentsRow {
  id: string;
  token: string;
  number: string;
  request_id: string | null;
  issued_at: string;
  sample: boolean;
  status: "valid" | "superseded" | "revoked";
  customer_phone: string;
  vehicle: Json;
  services: string[];
  parts: Json;
  electrical_readings: Json;
  alignment_readings: Json;
  photos: Json;
  warranty_items: Json;
  created_at: string;
}

/** جدول media */
export interface MediaRow {
  id: string;
  bucket: string;
  path: string;
  alt: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  kind: "catalog" | "vehicle" | "key_set" | "document_photo" | "istimara" | "review" | "return" | "damage" | "package" | "supplier_invoice" | "receipt" | "other";
  uploaded_by: string | null;
  created_at: string;
}

/** جدول message_templates */
export interface MessageTemplatesRow {
  key: string;
  name: string;
  body: string;
  sort: number;
  updated_at: string;
}

/** جدول notifications */
export interface NotificationsRow {
  id: string;
  request_id: string;
  template_key: string;
  channel: string;
  body: string;
  opened_by: string | null;
  opened_at: string | null;
  sent_by: string | null;
  sent_at: string | null;
  created_at: string;
}

/** جدول origins */
export interface OriginsRow {
  id: string;
  name: string;
  city: string;
  short_address: string | null;
  phone: string | null;
  notes: string | null;
  sort: number;
  updated_at: string;
}

/** جدول out_of_scope_terms */
export interface OutOfScopeTermsRow {
  term: string;
  sort: number;
  updated_at: string;
}

/** جدول part_categories */
export interface PartCategoriesRow {
  key: string;
  system: string | null;
  name: string;
  published: boolean;
  sort: number;
  updated_at: string;
}

/** جدول part_systems */
export interface PartSystemsRow {
  key: string;
  name: string;
  hint: string;
  icon: string;
  sort: number;
  updated_at: string;
}

/** جدول part_types */
export interface PartTypesRow {
  key: string;
  category_key: string;
  system: string | null;
  name: string;
  synonyms: string[];
  common: boolean;
  zone_id: string | null;
  near_zone_id: string | null;
  glyph: string | null;
  image_url: string | null;
  published: boolean;
  scope_note: "inside_engine" | "inside_gearbox" | "body" | "borderline" | null;
  sort: number;
  default_box: DefaultBox | null;
  ship_policy: "ship" | "ground_only" | "freight" | "centre_only";
  separate_carton: boolean;
  carrier_approval_required: boolean;
  vin_exempt: boolean;
  updated_at: string;
}

/** جدول payments */
export interface PaymentsRow {
  id: string;
  request_id: string;
  kind: "payment" | "refund";
  method: "cash" | "manual_link" | "moyasar";
  amount: number;
  reference: string | null;
  actor: string | null;
  at: string;
  note: string | null;
  reconciled_at: string | null;
  reconciled_by: string | null;
}

/** جدول permissions */
export interface PermissionsRow {
  key: string;
  label: string;
  grantable: boolean;
  sort: number;
}

/** جدول policies */
export interface PoliciesRow {
  slug: string;
  title: string;
  body: string | null;
  status: "draft" | "approved";
  version: number;
  approved_at: string | null;
  approved_by: string | null;
  updated_at: string;
}

/** جدول price_costs */
export interface PriceCostsRow {
  price_id: string;
  cost: number;
  updated_at: string;
  updated_by: string | null;
}

/** جدول price_history */
export interface PriceHistoryRow {
  id: number;
  item_type: string;
  item_ref: string;
  grade: string | null;
  generation_id: string | null;
  field: "price" | "warranty_months" | "available" | "cost";
  old_value: Json | null;
  new_value: Json | null;
  source: "manual" | "excel" | "price_request";
  batch_id: string | null;
  actor: string | null;
  at: string;
}

/** جدول price_requests */
export interface PriceRequestsRow {
  id: string;
  request_id: string;
  request_item_id: string | null;
  item_type: "part" | "labor" | "key_set" | "tasfiya" | "tow" | "shipping";
  item_ref: string | null;
  grade: string | null;
  generation_id: string | null;
  status: "open" | "priced" | "cancelled";
  created_at: string;
  priced_at: string | null;
  priced_by: string | null;
  priced_scope: "generation" | "general" | "request" | null;
}

/** جدول prices */
export interface PricesRow {
  id: string;
  item_type: "part" | "labor" | "key_set" | "tasfiya" | "tow";
  item_ref: string;
  grade: string | null;
  generation_id: string | null;
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
  updated_at: string;
  updated_by: string | null;
}

/** جدول rate_limits */
export interface RateLimitsRow {
  key: string;
  window_start: string;
  count: number;
}

/** جدول request_events */
export interface RequestEventsRow {
  id: string;
  request_id: string;
  type: "stage" | "payment" | "note" | "notification" | "shipment" | "price" | "discount" | "edit";
  from_stage: string | null;
  to_stage: string | null;
  data: Json | null;
  actor_type: "customer" | "staff" | "system";
  actor_id: string | null;
  at: string;
  late: boolean;
}

/** جدول request_item_costs */
export interface RequestItemCostsRow {
  request_item_id: string;
  purchase_cost: number | null;
  supplier_code: string | null;
  supplier_invoice_media_id: string | null;
  at: string;
  by: string | null;
}

/** جدول request_items */
export interface RequestItemsRow {
  id: string;
  request_id: string;
  sort: number;
  item_type: "part" | "labor" | "key_set" | "tasfiya" | "tow" | "service";
  item_ref: string | null;
  label: string;
  grade: string | null;
  quantity: number;
  vehicle: ItemVehicle | null;
  unit_price: number | null;
  warranty_months: number | null;
  price_locked_at: string | null;
  status: "active" | "unavailable" | "removed";
  matched_by: string | null;
  matched_at: string | null;
  part_number: string | null;
  alternatives: string[] | null;
  brand: string | null;
  created_at: string;
}

/** جدول request_notes */
export interface RequestNotesRow {
  id: string;
  request_id: string;
  body: string;
  author: string | null;
  created_at: string;
}

/** جدول request_services */
export interface RequestServicesRow {
  request_id: string;
  sort: number;
  service_slug: string | null;
  label: string;
}

/** جدول requests */
export interface RequestsRow {
  id: string;
  code: string;
  kind: "booking" | "keys" | "part" | "tasfiya" | "tow";
  stage: "requested" | "awaiting_data" | "confirmed" | "paid" | "prep" | "install" | "ready" | "shipped" | "delivered" | "cancelled";
  payment_status: "unpaid" | "paid" | "refunded" | "partially_refunded" | "expired";
  customer_id: string;
  idempotency_key: string | null;
  customer_name: string;
  customer_phone: string;
  vehicle_id: string | null;
  vehicle_slug: string | null;
  vehicle_label: string;
  vehicle_generation_id: string | null;
  service_key: string;
  service_label: string;
  problem_text: string | null;
  slot_date: string | null;
  slot_time: string | null;
  notes: string;
  details: RequestDetailJson[];
  approved_date: string | null;
  approved_time: string | null;
  amount: number | null;
  payment_type: "full" | "deposit" | "cash" | null;
  payment_confirmation: "moyasar" | "cash" | "manual_link" | null;
  promise_days_min: number | null;
  promise_days_max: number | null;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  paid_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  fulfillment: "fit" | "pickup" | "ship" | "local" | null;
  city_id: string | null;
  address_id: string | null;
  origin_id: string | null;
  invoice_id: string | null;
  vin: string | null;
  istimara_media_id: string | null;
  items_subtotal: number | null;
  shipping_fee: number | null;
  total: number | null;
  fee_basis: FeeBasis | null;
  submitted_at: string;
  paused_ms: number;
  awaiting_since: string | null;
  awaiting_fields: string[] | null;
  payment_link_sent_at: string | null;
  approved_by: string | null;
  approval_snapshot: ApprovalSnapshot | null;
  deposit_percent: number | null;
  discount_amount: number | null;
  kashfiya: KashfiyaJson | null;
  needs_attention: string | null;
}

/** جدول returns */
export interface ReturnsRow {
  id: string;
  request_id: string;
  type: "withdrawal" | "our_error" | "transit_damage" | "warranty";
  reason: string | null;
  items: { request_item_id: string; quantity?: number }[];
  photos: string[];
  status: "submitted" | "approved" | "rejected" | "received" | "inspected" | "refunded" | "closed";
  shipping_borne_by: "customer" | "centre" | null;
  inspection_result: "restock" | "supplier_claim" | "installed_reject" | "transit_damaged" | null;
  part_fate: string | null;
  receipt_number: string;
  return_shipment_id: string | null;
  refund_amount: number | null;
  decided_by: string | null;
  created_at: string;
  updated_at: string;
  decision_note: string | null;
  decided_at: string | null;
}

/** جدول reviews */
export interface ReviewsRow {
  id: string;
  request_id: string;
  token: string;
  used_at: string | null;
  part_rating: number | null;
  packing_rating: number | null;
  delivery_rating: number | null;
  matched: boolean | null;
  comment: string | null;
  photo_media_id: string | null;
  status: "pending" | "published" | "hidden";
  show_name: boolean;
  created_at: string;
}

/** جدول saved_views */
export interface SavedViewsRow {
  id: string;
  staff_id: string;
  screen: string;
  name: string;
  filters: Json;
  created_at: string;
}

/** جدول search_aliases */
export interface SearchAliasesRow {
  term: string;
  target_kind: "system" | "category" | "link";
  target: string;
  label: string | null;
  hint: string | null;
  hidden: boolean;
  sort: number;
  updated_at: string;
}

/** جدول services */
export interface ServicesRow {
  slug: string;
  specialty: "alignment" | "electrical";
  name: string;
  hint: string;
  icon: string;
  sort: number;
  published: boolean;
  updated_at: string;
}

/** جدول settings */
export interface SettingsRow {
  key: string;
  value: Json;
  is_public: boolean;
  updated_at: string;
  updated_by: string | null;
}

/** جدول shipment_costs */
export interface ShipmentCostsRow {
  shipment_id: string;
  cost: number;
  updated_at: string;
  updated_by: string | null;
}

/** جدول shipment_events */
export interface ShipmentEventsRow {
  id: string;
  shipment_id: string;
  at: string;
  raw_status: string | null;
  status: "created" | "picked_up" | "in_transit" | "out_for_delivery" | "at_pickup_point" | "delivered" | "failed" | "returned" | "lost" | null;
  location: string | null;
  source: "webhook" | "poll" | "manual";
  external_event_id: string | null;
  late: boolean;
  recorded_at: string;
  actor: string | null;
}

/** جدول shipment_items */
export interface ShipmentItemsRow {
  shipment_id: string;
  request_item_id: string;
  package_id: string | null;
  quantity: number;
}

/** جدول shipment_packages */
export interface ShipmentPackagesRow {
  id: string;
  shipment_id: string;
  box_label: string | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  weight_g: number;
  photo_part_media_id: string;
  photo_inside_media_id: string;
  photo_closed_media_id: string;
  created_at: string;
}

/** جدول shipments */
export interface ShipmentsRow {
  id: string;
  request_id: string | null;
  kind: "customer" | "restock" | "order_supply" | "return" | "reship";
  origin_id: string;
  carrier_id: string | null;
  carrier_name: string | null;
  lane: "parcel" | "freight";
  status: "created" | "picked_up" | "in_transit" | "out_for_delivery" | "at_pickup_point" | "delivered" | "failed" | "returned" | "lost";
  status_at: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  label_url: string | null;
  carrier_ref: string | null;
  transport_doc_no: string | null;
  freight_office: string | null;
  declared_value: number | null;
  chargeable_weight_g: number | null;
  billed_weight_g: number | null;
  expected_at: string | null;
  last_checked_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  pod_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** جدول shipping_rates */
export interface ShippingRatesRow {
  id: string;
  fee_zone_id: string;
  lane: "parcel" | "freight";
  max_weight_kg: number;
  fee: number;
  effective_from: string | null;
  updated_at: string;
}

/** جدول site */
export interface SiteRow {
  id: number;
  name_ar: string;
  name_en: string;
  code: string;
  legal_name: string;
  unified_number: string;
  city: string;
  whatsapp: string;
  phone_e164: string;
  phone_display: string;
  map_url: string;
  address: string | null;
  vat_inclusive: boolean | null;
  business_platform_id: string | null;
  municipal_license: string | null;
  closed_weekdays: number[];
  opening_periods: OpeningPeriodJson[];
  reply_within_hours: number;
  tow_policy: string;
  tow_scope: string;
  tow_excludes: string;
  updated_at: string;
}

/** جدول staff */
export interface StaffRow {
  id: string;
  username: string;
  display_name: string;
  role: "leader" | "supervisor" | "agent";
  active: boolean;
  must_change_password: boolean;
  mfa_required: boolean;
  sessions_revoked_at: string | null;
  failed_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

/** جدول staff_login_locks */
export interface StaffLoginLocksRow {
  username: string;
  failed_attempts: number;
  locked_until: string | null;
  updated_at: string;
}

/** جدول staff_logins */
export interface StaffLoginsRow {
  id: number;
  staff_id: string | null;
  username: string | null;
  at: string;
  user_agent: string | null;
  ip: string | null;
  success: boolean;
}

/** جدول staff_permissions */
export interface StaffPermissionsRow {
  staff_id: string;
  permission_key: string;
  granted_by: string | null;
  created_at: string;
}

/** جدول stage_transitions */
export interface StageTransitionsRow {
  id: number;
  kind: "booking" | "keys" | "part" | "tasfiya" | "tow" | null;
  from_stage: string;
  to_stage: string;
  permission: "customer" | "approve" | "confirm_payment" | "ship" | "cancel";
  requires: string[];
}

/** جدول suppliers */
export interface SuppliersRow {
  code: string;
  name: string;
  return_terms: string | null;
  warranty_terms: string | null;
  updated_at: string;
}

/** جدول symptoms */
export interface SymptomsRow {
  id: string;
  text: string;
  specialty: "alignment" | "electrical";
  service_slug: string;
  urgency: "normal" | "soon" | "now";
  note: string;
  sort: number;
  updated_at: string;
}

/** جدول tasfiya_offers */
export interface TasfiyaOffersRow {
  slug: string;
  title: string;
  vehicle_slug: string;
  year_from: number;
  year_to: number;
  prices: Record<string, null>;
  published: boolean;
  sort: number;
  updated_at: string;
}

/** جدول tasfiya_parts */
export interface TasfiyaPartsRow {
  key: string;
  name: string;
  note: string;
  category_key: string;
  sort: number;
  updated_at: string;
}

/** جدول tasfiya_steps */
export interface TasfiyaStepsRow {
  n: number;
  text: string;
  updated_at: string;
}

/** جدول vehicle_generations */
export interface VehicleGenerationsRow {
  id: string;
  vehicle_slug: string;
  code: string | null;
  label: string;
  year_from: number | null;
  year_to: number | null;
  body: string;
  verified: boolean;
  sort: number;
  updated_at: string;
}

/** جدول vehicle_images */
export interface VehicleImagesRow {
  generation_id: string;
  image_url: string;
  alt: string;
  sort: number;
  updated_at: string;
}

/** جدول vehicles */
export interface VehiclesRow {
  slug: string;
  brand_ar: string;
  model_ar: string;
  brand_en: string;
  model_en: string;
  priority: "A" | "B" | "C";
  body: string;
  enabled: boolean;
  sort: number;
  updated_at: string;
}

/** جدول warranty_rules */
export interface WarrantyRulesRow {
  category_key: string;
  grade_key: string;
  months: number | null;
  updated_at: string;
}

/** كل الجداول باسمها */
export interface Tables {
  activity_log: ActivityLogRow;
  addresses: AddressesRow;
  agent_task_costs: AgentTaskCostsRow;
  agent_tasks: AgentTasksRow;
  arrival_checks: ArrivalChecksRow;
  booking_periods: BookingPeriodsRow;
  booking_rules: BookingRulesRow;
  carrier_claims: CarrierClaimsRow;
  carrier_pickups: CarrierPickupsRow;
  carriers: CarriersRow;
  carts: CartsRow;
  cash_closings: CashClosingsRow;
  cities: CitiesRow;
  city_lanes: CityLanesRow;
  content_versions: ContentVersionsRow;
  customer_notes: CustomerNotesRow;
  customer_vehicles: CustomerVehiclesRow;
  customers: CustomersRow;
  dash_lights: DashLightsRow;
  demand_gap: DemandGapRow;
  diagram_zones: DiagramZonesRow;
  discount_requests: DiscountRequestsRow;
  faq: FaqRow;
  fee_zones: FeeZonesRow;
  grades: GradesRow;
  inventory: InventoryRow;
  inventory_costs: InventoryCostsRow;
  inventory_moves: InventoryMovesRow;
  invoice_counters: InvoiceCountersRow;
  invoices: InvoicesRow;
  key_sets: KeySetsRow;
  maintenance_documents: MaintenanceDocumentsRow;
  media: MediaRow;
  message_templates: MessageTemplatesRow;
  notifications: NotificationsRow;
  origins: OriginsRow;
  out_of_scope_terms: OutOfScopeTermsRow;
  part_categories: PartCategoriesRow;
  part_systems: PartSystemsRow;
  part_types: PartTypesRow;
  payments: PaymentsRow;
  permissions: PermissionsRow;
  policies: PoliciesRow;
  price_costs: PriceCostsRow;
  price_history: PriceHistoryRow;
  price_requests: PriceRequestsRow;
  prices: PricesRow;
  rate_limits: RateLimitsRow;
  request_events: RequestEventsRow;
  request_item_costs: RequestItemCostsRow;
  request_items: RequestItemsRow;
  request_notes: RequestNotesRow;
  request_services: RequestServicesRow;
  requests: RequestsRow;
  returns: ReturnsRow;
  reviews: ReviewsRow;
  saved_views: SavedViewsRow;
  search_aliases: SearchAliasesRow;
  services: ServicesRow;
  settings: SettingsRow;
  shipment_costs: ShipmentCostsRow;
  shipment_events: ShipmentEventsRow;
  shipment_items: ShipmentItemsRow;
  shipment_packages: ShipmentPackagesRow;
  shipments: ShipmentsRow;
  shipping_rates: ShippingRatesRow;
  site: SiteRow;
  staff: StaffRow;
  staff_login_locks: StaffLoginLocksRow;
  staff_logins: StaffLoginsRow;
  staff_permissions: StaffPermissionsRow;
  stage_transitions: StageTransitionsRow;
  suppliers: SuppliersRow;
  symptoms: SymptomsRow;
  tasfiya_offers: TasfiyaOffersRow;
  tasfiya_parts: TasfiyaPartsRow;
  tasfiya_steps: TasfiyaStepsRow;
  vehicle_generations: VehicleGenerationsRow;
  vehicle_images: VehicleImagesRow;
  vehicles: VehiclesRow;
  warranty_rules: WarrantyRulesRow;
}

export type TableName = keyof Tables;
/* </generated:tables> */

// <admin:shipping:types>
/** مدخل carrier_claim_save (<admin:shipping>) */
export interface CarrierClaimInput {
  kind?: "damage" | "loss";
  return_id?: string | null;
  status?: CarrierClaimsRow["status"];
  claimed_amount?: number | null;
  recovered_amount?: number | null;
  deadline_at?: string | null;
  note?: string | null;
}

/** مدخل return_progress (<admin:shipping>) */
export interface ReturnProgressInput {
  status?: "received" | "inspected";
  shipping_borne_by?: "customer" | "centre";
  inspection_result?: "restock" | "supplier_claim" | "installed_reject" | "transit_damaged";
  part_fate?: string | null;
  return_shipment_id?: string | null;
}
// </admin:shipping:types>

// ===================================================================================
// أسماء مختصرة للقيم المحددة بقيود الجداول
// ===================================================================================

export type RequestKind = RequestsRow["kind"];
export type RequestStage = RequestsRow["stage"];
export type PaymentStatus = RequestsRow["payment_status"];
export type PaymentType = NonNullable<RequestsRow["payment_type"]>;
export type Fulfillment = NonNullable<RequestsRow["fulfillment"]>;
export type RequestItemType = RequestItemsRow["item_type"];
export type RequestItemStatus = RequestItemsRow["status"];
export type PriceItemType = PricesRow["item_type"];
export type PriceSource = PriceHistoryRow["source"];
export type PriceScope = NonNullable<PriceRequestsRow["priced_scope"]>;
export type StaffRole = StaffRow["role"];
export type ShipPolicy = PartTypesRow["ship_policy"];
export type ShipmentStatus = ShipmentsRow["status"];
export type ShipmentKind = ShipmentsRow["kind"];
export type Lane = ShipmentsRow["lane"];
export type PaymentMethod = PaymentsRow["method"];
export type InvoiceType = InvoicesRow["type"];
export type InvoiceKind = InvoicesRow["kind"];
export type ReturnType = ReturnsRow["type"];
export type ReturnStatus = ReturnsRow["status"];
export type RequestEventType = RequestEventsRow["type"];
export type ActorType = RequestEventsRow["actor_type"];
export type MediaKind = MediaRow["kind"];

/** الصلاحيات: القابلة للمنح للمشرف، وغير القابلة للقائد وحده دائماً */
export type GrantablePermission =
  | "approve"
  | "confirm_payment"
  | "cancel"
  | "refund"
  | "ship"
  | "edit_content"
  | "edit_catalog"
  | "view_full_phone"
  | "reports";
export type LeaderPermission = "prices" | "costs" | "fees" | "users" | "settings";
export type PermissionKey = GrantablePermission | LeaderPermission;

/** صلاحية صف الانتقال: «customer» = العميل نفسه على طلبه */
export type TransitionPermission = StageTransitionsRow["permission"];

/** شروط جدول الانتقالات (الخطة §6) */
export type TransitionCondition =
  | "priced"
  | "paid"
  | "paid_or_cash"
  | "matched"
  | "shipment"
  | "ship"
  | "not_ship"
  | "onsite"
  | "unpaid";

// ===================================================================================
// أشكال أعمدة jsonb
// ===================================================================================

/** سيارة البند وسيارة سلة العميل */
export interface ItemVehicle {
  vehicle_slug: string | null;
  generation_id: string | null;
  label: string;
}

/** الكرتون الافتراضي لنوع القطعة: الأبعاد بالسنتيمتر والوزن بالكيلوغرام */
export interface DefaultBox {
  l: number;
  w: number;
  h: number;
  weight_kg: number;
}

export interface CartItem {
  item_type: PriceItemType;
  item_ref: string;
  grade: string | null;
  quantity: number;
  vehicle: ItemVehicle | null;
}

export interface OpeningPeriodJson {
  key: string;
  name: string;
  from: string;
  to: string;
}

/** تفاصيل منظمة في الطلب: نوع المفتاح، طريقة الاستلام، الجودة … */
export interface RequestDetailJson {
  label: string;
  value: string;
}

/** قراءات الكشفية وصورها قبل «سلّم» — تنتقل كما هي إلى وثيقة الصيانة */
export interface KashfiyaJson {
  electrical_readings?: { label: string; before: string; after: string }[];
  alignment_readings?: Json[];
  photos?: { key: "before" | "after"; label: string; image_url: string | null }[];
}

/** طرد في أساس الرسوم (FeeBasisParcel في src/lib/domain/shipping.ts) */
export interface FeeBasisParcel {
  chargeable_kg: number;
  actual_kg: number;
  volume_cm3: number;
  oversize: boolean;
  /** رسم الطرد من شريحته (مسار الطرود)، أو null */
  fee: number | null;
  rate_max_kg: number | null;
  items: { item_ref: string; quantity: number }[];
}

export type ShippingQuoteStatus = "ok" | "needs_quote" | "blocked";

/** أسباب المنع (blocked) و«بعد التأكيد» (needs_quote) — نفس ShippingQuoteReason في src/lib/domain/shipping.ts */
export type ShippingQuoteReason =
  | "delivery_disabled"
  | "city_unknown"
  | "city_inactive"
  | "empty"
  | "centre_only"
  | "not_shippable"
  | "carrier_approval"
  | "missing_box"
  | "unknown_part"
  | "no_zone"
  | "no_rate"
  | "freight_quote";

/** أساس رسوم الشحن (FeeBasis في src/lib/domain/shipping.ts)، وفي requests.fee_basis معه حالة العرض وسببه */
export interface FeeBasis {
  city_id: string;
  zone_id: string | null;
  zone_name: string | null;
  lane: Lane;
  divisor: number;
  step_kg: number;
  max_parcel_kg: number;
  /** مجموع الوزن المحتسب للطرود، أو وزن الشحنة كلها في نقل المدن */
  chargeable_kg: number;
  /** شريحة نقل المدن المستعملة */
  rate_max_kg: number | null;
  parcels: FeeBasisParcel[];
  /** فيه نوع بخدمة برية (الدينمو والسلف): أيامها في الوعد */
  ground_only: boolean;
  free_shipping: boolean;
  rate_date: string | null;
  /** في requests.fee_basis: حالة العرض وقت الإرسال، و«quoted» بعد تسعير القائد للشحن */
  status?: ShippingQuoteStatus | "quoted";
  reason?: ShippingQuoteReason | null;
  quoted_fee?: number;
}

export interface BlockedItem {
  item_ref: string;
  name: string | null;
  reason: Extract<ShippingQuoteReason, "centre_only" | "not_shippable" | "carrier_approval" | "missing_box" | "unknown_part">;
}

/** نتيجة quote_shipping وحساب submit_order (نفس shippingQuote في src/lib/domain/shipping.ts بلا نص الرسالة) */
export interface ShippingQuote {
  status: ShippingQuoteStatus;
  /** بالهللة: رقم واحد للطلب، أو null («بعد التأكيد» أو ممنوع) */
  fee: number | null;
  basis: FeeBasis | null;
  reason: ShippingQuoteReason | null;
  blocked_items: BlockedItem[];
  /** مفتاح أول بند ممنوع */
  detail?: string;
}

/** نسخة الاعتماد في الطلب (requests.approval_snapshot) */
export interface ApprovalSnapshot {
  recipient: { name: string; phone: string };
  address: AddressesRow | null;
  city: { id: string; name_ar: string; name_en: string | null; carrier_codes: Record<string, string>; delivery_method: string | null } | null;
  origin_id: string | null;
  fee_basis: FeeBasis | null;
  shipping_fee: number | null;
  items: {
    id: string;
    item_type: RequestItemType;
    item_ref: string | null;
    label: string;
    grade: string | null;
    quantity: number;
    unit_price: number;
    warranty_months: number | null;
    vehicle: ItemVehicle | null;
  }[];
  removed_items: { id: string; label: string; status: RequestItemStatus }[];
  items_subtotal: number;
  discount_amount: number | null;
  total: number;
  payment_type: PaymentType;
  amount: number;
  deposit_percent: number | null;
  promise: { days_min: number | null; days_max: number | null; lane: { ship_days_min: number | null; ship_days_max: number | null } | null };
  return_days: number | null;
  policy_versions: Record<string, number>;
  approved_at: string;
}

/** بند في الفاتورة — من بنود الطلب لا من جدول الأسعار */
export interface InvoiceLine {
  request_item_id?: string;
  item_type: RequestItemType | "shipping" | "discount";
  label: string;
  grade?: string | null;
  grade_name?: string | null;
  brand?: string | null;
  part_number?: string | null;
  quantity: number;
  unit_price: number;
  total: number;
  warranty_months: number | null;
}

/** نتيجة profit_report: صف لكل طلب مدفوع، والتجميع في src/lib/db/admin/accounting.ts */
export interface ProfitReportRow {
  request_id: string;
  code: string;
  paid_day: string;
  sales: number;
  purchase_cost: number;
  shipping_cost: number;
  /** بنود قطعة نشطة بلا سعر شراء مسجّل */
  missing_cost: number;
}
export interface ProfitReport {
  from: string;
  to: string;
  rows: ProfitReportRow[];
}

export interface InvoiceSeller {
  name: string;
  unified_number: string;
  address: string | null;
  /** في «فاتورة ضريبية مبسطة» فقط */
  vat_number: string | null;
}

/** نفس invoiceBuyer في src/lib/domain/vat.ts: بلا عنوان التسليم */
export interface InvoiceBuyer {
  name: string | null;
  /** مخفي جزئياً «•••••••567» */
  phone: string | null;
}

// ===================================================================================
// الإعدادات (§5.11)
// ===================================================================================

export interface VatSetting {
  mode: "registered" | "unregistered";
  vat_number: string | null;
  /** «YYYY-MM-DD» بتوقيت الرياض: من هذا اليوم «فاتورة مبيعات» للفواتير الجديدة */
  deregistration_effective_date: string | null;
}

export interface HoursSetting {
  /** 5 = الجمعة (ترقيم getDay) */
  closed_weekdays: number[];
  periods: OpeningPeriodJson[];
}

export interface TowBand {
  key: string;
  label: string;
  scope: "inside" | "outside";
  km_from: number;
  km_to: number | null;
}

export interface SettingValues {
  center: {
    name_ar: string;
    name_en: string;
    legal_name: string;
    unified_number: string;
    city: string;
    whatsapp: string;
    phone_e164: string;
    phone_display: string;
    map_url: string;
    address: string | null;
    business_platform_id: string | null;
    municipal_license: string | null;
    invoice_address: string | null;
  };
  hours: HoursSetting;
  holidays: { date: string; name: string }[];
  seasons: { from: string; to: string; extra_days?: Record<string, number>; paused_cities?: string[]; note?: string; hours?: HoursSetting }[];
  /** مجموعة الخدمة (alignment | electrical) ← عدد الحجوزات في الموعد الواحد، وبلا مفتاح = بلا حد */
  slot_capacity: Partial<Record<"alignment" | "electrical", number>>;
  outside_hours_offset_hours: number;
  reply_window_hours: number;
  payment_window_hours: number;
  show_prices: boolean;
  deposit_percent: number | null;
  city_delivery_enabled: boolean;
  vin_required_for_delivery: boolean;
  local_delivery_enabled: boolean;
  vat: VatSetting;
  free_shipping_threshold: number | null;
  return_days: number;
  damage_report_hours: number;
  volumetric_divisor: number;
  weight_rounding_kg: number;
  max_parcel_kg: number;
  agent_hours: HoursSetting | null;
  agent_reply_hours: number;
  margin_alert_percent: number | null;
  quiet_hours: { from: string; to: string };
  istimara_retention_days: number;
  stale_shipment_days: number;
  late_credit: { enabled: boolean; amount: number | null };
  tow_bands: TowBand[];
  cutoff_prep_hours: { hail: number | null; riyadh: number | null };
  /** إعدادات محرك الوعد (src/lib/promise-engine.ts): أيام التوريد والتجهيز وحدود الثقة */
  promise: PromiseSettings;
  trial_mode: boolean;
}

export type SettingKey = keyof SettingValues;

// ===================================================================================
// دوال RPC: المدخلات بأسماء معاملاتها كما تمرَّر لـ supabase.rpc، والمخرجات
// ===================================================================================

/** نتيجة resolve_price: الصف المختار = صف الجيل إن كان سعره غير null، وإلا الصف العام */
export interface ResolvedPrice {
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
  scope: "generation" | "general" | null;
  price_id: string | null;
}

export interface SubmitOrderItem {
  item_type: "part" | "labor" | "key_set" | "tasfiya" | "tow";
  /** null لطقم لم يُحدَّد أو سطحة بلا شريحة (تُسعَّر لهذا الطلب) */
  item_ref: string | null;
  grade?: string | null;
  quantity?: number;
  vehicle?: ItemVehicle | null;
  /** الاسم لما بلا مرجع («أخرى») */
  label?: string;
}

/** مدخل submit_order — السعر لا يُرسل: الخادم يعيد حسابه من الجداول */
export interface SubmitOrderPayload {
  idempotency_key: string;
  kind: RequestKind;
  customer_name?: string;
  vehicle?: { vehicle_id?: string | null; vehicle_slug?: string | null; generation_id?: string | null; label?: string };
  service_key?: string;
  service_label?: string;
  /** خدمات الحجز بترتيب الاختيار — service_slug null لـ«أخرى» */
  services?: { service_slug: string | null; label: string }[];
  problem_text?: string | null;
  slot_date?: string | null;
  slot_time?: string | null;
  notes?: string;
  details?: RequestDetailJson[];
  /** بنود السلة؛ الحجز بلا بنود يأخذ شغل اليد من خدماته */
  items?: SubmitOrderItem[];
  fulfillment?: Fulfillment;
  city_id?: string | null;
  address_id?: string | null;
  vin?: string | null;
  istimara_media_id?: string | null;
  consent: { order_messages: true; text: string; marketing?: boolean };
  promise_days_min?: number | null;
  promise_days_max?: number | null;
}

export interface PriceValues {
  price?: number | null;
  warranty_months?: number | null;
  available?: boolean | null;
}

/** صف استيراد Excel: المفتاح الموجود يُكتب وnull يمسح، والغائب لا يتغير */
export interface PriceBatchRow extends PriceValues {
  item_type: PriceItemType;
  item_ref: string;
  grade: string | null;
  generation_id: string | null;
  cost?: number | null;
}

export interface ShipmentPackageInput {
  box_label?: string | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  weight_g: number;
  photo_part_media_id: string;
  photo_inside_media_id: string;
  photo_closed_media_id: string;
}

export interface CreateShipmentInput {
  kind?: ShipmentKind;
  origin_id?: string;
  carrier_id?: string | null;
  carrier_name?: string | null;
  lane?: Lane;
  tracking_number?: string | null;
  tracking_url?: string | null;
  label_url?: string | null;
  transport_doc_no?: string | null;
  freight_office?: string | null;
  declared_value?: number | null;
  expected_at?: string | null;
  packages: ShipmentPackageInput[];
  items?: { request_item_id: string; quantity?: number; package_index?: number }[];
}

/** صورة كشفية في وثيقة الرمز: مسارها في حاويتها الخاصة (token_document_photos) */
export interface TokenDocumentPhoto {
  key: "before" | "after";
  id: string;
  bucket: string;
  path: string;
}

export interface TokenDocument {
  id: string;
  token: string;
  number: string;
  issued_at: string;
  sample: boolean;
  status: MaintenanceDocumentsRow["status"];
  /** «•••••••567» — الرقم الكامل لا يخرج من الجدول */
  customer_phone_masked: string | null;
  vehicle: Json;
  services: string[];
  parts: Json;
  electrical_readings: Json;
  alignment_readings: Json;
  photos: Json;
  warranty_items: Json;
}

export interface TokenInvoice {
  id: string;
  number: number;
  kind: InvoiceKind;
  type: InvoiceType;
  is_trial: boolean;
  issued_at: string;
  lines: InvoiceLine[];
  subtotal: number;
  vat_amount: number;
  total: number;
  seller: InvoiceSeller;
  buyer: InvoiceBuyer;
  qr_payload: string | null;
  request_code: string;
  original_number: number | null;
  credited: boolean;
}

export interface TokenReview {
  request_code: string;
  kind: RequestKind;
  fulfillment: Fulfillment | null;
  items: string[];
  used: boolean;
}

export interface ReviewInput {
  part_rating: 1 | 2 | 3 | 4 | 5;
  packing_rating?: 1 | 2 | 3 | 4 | 5 | null;
  delivery_rating?: 1 | 2 | 3 | 4 | 5 | null;
  /** «القطعة طابقت سيارتك؟» */
  matched?: boolean | null;
  comment?: string | null;
  photo_media_id?: string | null;
  show_name?: boolean;
}

export interface ReturnInput {
  type: ReturnType;
  reason?: string | null;
  items: { request_item_id: string; quantity?: number }[];
  photos?: string[];
}

export interface StaffSessions {
  logins: { at: string; user_agent: string | null; ip: string | null; success: boolean }[];
  /** null إن لم تُقرأ جلسات auth (المفتاح السري يكمل من الخادم) */
  sessions: { id: string; created_at: string; updated_at: string; aal: string | null; user_agent: string | null; ip: string | null }[] | null;
}

/** صف في قائمة العملاء (admin_customers_search) */
export interface AdminCustomerListRow {
  id: string;
  name: string | null;
  /** كاملاً بصلاحية view_full_phone، وإلا «•••••••567» */
  phone: string;
  blocked: boolean;
  created_at: string;
  orders_count: number;
  open_orders: number;
  last_order_at: string | null;
}

export interface AdminCustomersPage {
  total: number;
  rows: AdminCustomerListRow[];
  phone_full: boolean;
}

/** ملف العميل (admin_customer_file) */
export interface AdminCustomerFile {
  phone_full: boolean;
  customer: {
    id: string;
    name: string | null;
    phone: string;
    blocked: boolean;
    blocked_reason: string | null;
    marketing_consent: boolean;
    order_messages_consent_at: string | null;
    created_at: string;
  };
  vehicles: { id: string; label: string; nickname: string | null; year: number | null; vin: string | null; plate: Json | null; created_at: string }[];
  addresses: {
    id: string;
    recipient_name: string;
    recipient_phone: string;
    city_id: string;
    city_name: string | null;
    district: string | null;
    street: string | null;
    short_address: string | null;
    building_number: string | null;
    additional_number: string | null;
    postal_code: string | null;
  }[];
  requests: {
    id: string;
    code: string;
    kind: RequestsRow["kind"];
    stage: RequestsRow["stage"];
    payment_status: RequestsRow["payment_status"];
    service_label: string;
    vehicle_label: string;
    total: number | null;
    created_at: string;
    delivered_at: string | null;
    cancelled_at: string | null;
  }[];
  invoices: { id: string; number: number; kind: InvoicesRow["kind"]; type: InvoicesRow["type"]; is_trial: boolean; total: number; issued_at: string; request_code: string }[];
  documents: { id: string; number: string; token: string; status: MaintenanceDocumentsRow["status"]; sample: boolean; issued_at: string; request_code: string }[];
  reviews: {
    id: string;
    request_code: string;
    part_rating: number | null;
    packing_rating: number | null;
    delivery_rating: number | null;
    matched: boolean | null;
    comment: string | null;
    status: ReviewsRow["status"];
    used_at: string | null;
  }[];
  notes: { id: string; body: string; author: string | null; author_name: string | null; created_at: string }[];
}

/** أداء موظف خلال فترة (admin_staff_performance) */
export interface AdminStaffPerformanceRow {
  staff_id: string;
  display_name: string;
  username: string;
  role: StaffRow["role"];
  active: boolean;
  handled: number;
  cancelled: number;
  discount_requested: number;
  discount_decided: number;
  approvals: { request_id: string; submitted_at: string; paused_ms: number; approved_at: string }[];
}

/** كل دوال RPC: Args بأسماء المعاملات، وReturns شكل الرد */
export interface RpcFunctions {
  // الموقع للزائر والعميل
  resolve_price: { Args: { p_item_type: PriceItemType; p_item_ref: string; p_grade?: string | null; p_generation_id?: string | null }; Returns: ResolvedPrice };
  resolve_warranty: { Args: { p_part_key: string; p_grade: string }; Returns: number | null };
  public_setting: { Args: { p_key: SettingKey }; Returns: Json | null };
  quote_shipping: {
    Args: { p_items: { item_type?: string; item_ref: string; quantity: number; status?: string }[]; p_city_id: string; p_subtotal?: number | null };
    Returns: ShippingQuote;
  };
  /** للخادم وحده (المفتاح السري): الزائر والعميل والموظف لا ينفّذونها */
  check_rate_limit: { Args: { p_scope: "otp_phone" | "otp_ip" | "public_form" | "staff_login" | "demand_gap"; p_subject: string }; Returns: boolean };
  log_demand_gap: {
    Args: {
      p_entry: {
        reason: DemandGapRow["reason"];
        oem_number?: string;
        part_name?: string;
        make?: string;
        model?: string;
        year?: number | null;
        city_name?: string;
        search_text?: string | null;
        vehicle?: ItemVehicle | null;
        query?: string | null;
      };
    };
    Returns: null;
  };
  token_document: { Args: { p_token: string }; Returns: TokenDocument | null };
  token_document_photos: { Args: { p_token: string }; Returns: TokenDocumentPhoto[] };
  token_invoice: { Args: { p_token: string }; Returns: TokenInvoice | null };
  token_review: { Args: { p_token: string }; Returns: TokenReview | null };
  submit_review: { Args: { p_token: string; p_review: ReviewInput }; Returns: { ok: true } };
  ensure_customer: { Args: { p_name?: string | null }; Returns: CustomersRow };
  submit_order: { Args: { payload: SubmitOrderPayload }; Returns: RequestsRow };
  customer_cancel: { Args: { p_request: string; p_reason?: string | null }; Returns: RequestsRow };
  customer_resume: { Args: { p_request: string; p_data: { vin?: string | null; istimara_media_id?: string | null; address_id?: string | null } }; Returns: RequestsRow };
  customer_update_address: { Args: { p_request: string; p_address_id: string }; Returns: { status: "updated" | "requested" } };
  submit_return: { Args: { p_request: string; p_return: ReturnInput }; Returns: ReturnsRow };
  arrival_check: { Args: { p_request: string; p_cartons_received: number; p_ok: boolean; p_note?: string | null }; Returns: ArrivalChecksRow };

  // اللوحة بجلسة الموظف
  transition_request: { Args: { p_request: string; p_expected: RequestStage; p_to: RequestStage; p_reason?: string | null }; Returns: RequestsRow };
  /** تغيير يدوي من مرحلة نهائية (delivered أو cancelled) — للقائد بسبب مكتوب */
  force_request_stage: { Args: { p_request: string; p_expected: RequestStage; p_to: RequestStage; p_reason: string }; Returns: RequestsRow };
  approve_request: {
    Args: {
      p_request: string;
      p_payment_type: PaymentType;
      p_origin_id?: string | null;
      p_approved_date?: string | null;
      p_approved_time?: string | null;
      p_reservations?: { request_item_id: string; inventory_id: string; quantity: number }[];
      p_expected?: RequestStage;
    };
    Returns: RequestsRow;
  };
  mark_message_opened: { Args: { p_request: string; p_template_key: string; p_body: string }; Returns: NotificationsRow };
  mark_payment_link_sent: { Args: { p_request: string; p_notification?: string | null }; Returns: RequestsRow };
  expire_payment: { Args: { p_request: string }; Returns: RequestsRow };
  confirm_payment: {
    Args: { p_request: string; p_method: "cash" | "manual_link"; p_amount: number; p_reference?: string | null; p_note?: string | null };
    Returns: RequestsRow;
  };
  refund_payment: {
    Args: { p_request: string; p_amount: number; p_reason: string; p_method?: "cash" | "manual_link"; p_reference?: string | null };
    Returns: RequestsRow;
  };
  issue_invoice: { Args: { p_request: string }; Returns: InvoicesRow };
  issue_credit_note: { Args: { p_invoice: string; p_reason?: string | null }; Returns: InvoicesRow };
  revoke_invoice_token: { Args: { p_invoice: string }; Returns: InvoicesRow };
  set_price: {
    Args: { p_item_type: PriceItemType; p_item_ref: string; p_grade: string | null; p_generation_id: string | null; p_values: PriceValues };
    Returns: PricesRow;
  };
  set_cost: { Args: { p_price_id: string; p_cost: number | null }; Returns: PriceCostsRow | null };
  apply_price_batch: { Args: { p_rows: PriceBatchRow[] }; Returns: { batch_id: string; rows: number; changes: number } };
  price_request_resolve: {
    Args: { p_price_request: string; p_price: number; p_scope: PriceScope; p_warranty_months?: number | null };
    Returns: PriceRequestsRow;
  };
  request_discount: { Args: { p_request: string; p_amount?: number | null; p_percent?: number | null; p_reason: string }; Returns: DiscountRequestsRow };
  decide_discount: { Args: { p_discount: string; p_approve: boolean; p_note?: string | null }; Returns: DiscountRequestsRow };
  add_request_items: {
    Args: { p_request: string; p_items: { item_type: "part" | "labor"; item_ref: string; grade?: string | null; quantity?: number; label?: string }[] };
    Returns: RequestItemsRow[];
  };
  set_customer_blocked: { Args: { p_customer: string; p_blocked: boolean; p_reason?: string | null }; Returns: CustomersRow };
  create_shipment: { Args: { p_request: string | null; p_shipment: CreateShipmentInput }; Returns: ShipmentsRow };
  record_shipment_event: {
    Args: {
      p_shipment: string;
      p_status: ShipmentStatus | string;
      p_at: string;
      p_raw_status?: string | null;
      p_location?: string | null;
      p_source?: ShipmentEventsRow["source"];
      p_external_event_id?: string | null;
      /** تغيير يدوي لحالة نهائية — للقائد */
      p_force?: boolean;
    };
    Returns: ShipmentEventsRow;
  };
  set_city_active: { Args: { p_city: string; p_active: boolean }; Returns: CitiesRow };

  // دخول الموظفين وجلساتهم
  staff_login_failed: { Args: { p_username: string; p_user_agent?: string | null; p_ip?: string | null }; Returns: { locked_until: string | null } };
  staff_login_status: { Args: { p_username: string }; Returns: { locked_until: string | null } };
  staff_login_succeeded: { Args: { p_user_agent?: string | null; p_ip?: string | null }; Returns: StaffRow };
  /** للخادم وحده بعد نجاح تغيير كلمة المرور في مزوّد الدخول */
  staff_password_changed: { Args: { p_staff: string }; Returns: null };
  staff_revoke_sessions: { Args: { p_staff: string }; Returns: StaffRow };
  staff_sessions: { Args: { p_staff: string }; Returns: StaffSessions };

  // مساعدات السياسات
  is_staff: { Args: Record<string, never>; Returns: boolean };
  is_leader: { Args: Record<string, never>; Returns: boolean };
  has_permission: { Args: { p: PermissionKey }; Returns: boolean };
  show_prices: { Args: Record<string, never>; Returns: boolean };

  // إضافات وكلاء اللوحة: كل وكيل يكتب بين علامتيه فقط
  // <admin:orders>
  /** «اعتمد» للوحة: يرفض الطلب بلا بنود، وما يُعمل في المركز بموعد صالح وسعته، ثم approve_request نفسها */
  order_approve: {
    Args: {
      p_request: string;
      p_payment_type: PaymentType;
      p_origin_id?: string | null;
      p_approved_date?: string | null;
      p_approved_time?: string | null;
      p_reservations?: { request_item_id: string; inventory_id: string; quantity: number }[];
      p_expected?: RequestStage;
    };
    Returns: RequestsRow;
  };
  /** «لم تتوفر» لبند قبل الاعتماد: يخرج من المجموع ويُسجَّل في الطلب المفقود، ورسم الشحن يُعاد حسابه */
  order_item_unavailable: { Args: { p_item: string; p_expected?: RequestStage }; Returns: RequestsRow };
  order_item_restore: { Args: { p_item: string; p_expected?: RequestStage }; Returns: RequestsRow };
  /** «بانتظار بيانات منك» بالحقول الناقصة، فيتوقف عدّاد الرد */
  order_request_data: { Args: { p_request: string; p_fields: ("vin" | "address")[]; p_expected?: RequestStage }; Returns: RequestsRow };
  /** حِمل مواعيد يوم «YYYY-MM-DD»: عدد الطلبات القائمة لكل موعد وكم منها في كل مجموعة خدمة */
  order_slot_load: { Args: { p_date: string }; Returns: { time: string; total: number; alignment: number; electrical: number }[] };
  order_reschedule: { Args: { p_request: string; p_date: string; p_time: string; p_reason?: string | null }; Returns: RequestsRow };
  order_set_tow_band: { Args: { p_request: string; p_band: string }; Returns: RequestsRow };
  order_set_tow_driver: { Args: { p_request: string; p_name: string; p_phone: string; p_plate?: string | null }; Returns: RequestsRow };
  /** تنبيه الهامش للمشرف: علم واحد بلا تكلفة ولا هامش (القرار 13) */
  order_margin_low: { Args: { p_request: string }; Returns: boolean };
  // </admin:orders>
  // <admin:today>
  // </admin:today>
  // <admin:prices>
  /** «طبّق على كل أجيال الموديل»: السعر نفسه لكل أجيال موديل واحد دفعة واحدة، ويرجع عدد الأجيال */
  set_model_price: {
    Args: { p_item_type: "part" | "labor"; p_item_ref: string; p_grade: string | null; p_vehicle_slug: string; p_values: PriceValues };
    Returns: number;
  };
  /** شرائح السطحة (الإعداد tow_bands) كلها مرة واحدة، وترجع المحفوظ. الشريحة المحذوفة يُمسح سعرها */
  set_tow_bands: { Args: { p_bands: TowBand[] }; Returns: TowBand[] };
  /** تنبيه الهامش للمشرف (القرار 13): معرّفات بنود الطلب التي قل هامشها عن حد القائد، بلا تكلفة ولا هامش */
  request_margin_alerts: { Args: { p_request: string }; Returns: string[] };
  // </admin:prices>
  // <admin:excel>
  // </admin:excel>
  // <admin:shipping>
  /** مطالبة الناقل: فتح (p_claim=null مع النوع والشحنة) أو تحديث الحالة والمبلغين */
  carrier_claim_save: { Args: { p_claim: string | null; p_shipment: string | null; p_data: CarrierClaimInput }; Returns: CarrierClaimsRow };
  /** استلام شحنة التموين بالعدّ: يزيد كمية حائل ويسجّل حركة لكل سطر، ويرجع عدد الأسطر */
  inventory_receive: { Args: { p_lines: { inventory_id: string; qty: number }[]; p_shipment?: string | null }; Returns: number };
  /** الكمية الجديدة لحائل بعد الجرد (لا تنزل عن المحجوز) */
  inventory_adjust: { Args: { p_inventory: string; p_qty: number }; Returns: InventoryRow };
  /** تقدّم طلب الإرجاع: الاستلام، والفحص عند الوصول، ومن يتحمل الشحن، ومصير القطعة */
  return_progress: { Args: { p_return: string; p_data: ReturnProgressInput }; Returns: ReturnsRow };
  /** قرار الإرجاع: موافقة أو رفض من «بانتظار القرار»، أو إغلاق بلا استرداد بعد الموافقة. بصلاحية الاعتماد */
  return_decide: {
    Args: { p_return: string; p_decision: "approved" | "rejected" | "closed"; p_note?: string | null; p_shipping_borne_by?: "customer" | "centre" | null };
    Returns: ReturnsRow;
  };
  /** استرداد الإرجاع: يسجّل الاسترداد على الطلب وينقل الإرجاع إلى «تم الاسترداد». بصلاحية الاسترداد، والعدول والتعويض بلا إرجاع للقائد */
  return_refund: {
    Args: { p_return: string; p_amount: number; p_method?: "cash" | "manual_link"; p_reference?: string | null; p_shipping_borne_by?: "customer" | "centre" | null };
    Returns: ReturnsRow;
  };
  // </admin:shipping>
  // <admin:catalog>
  /** «استرجع هذه النسخة»: يعيد صف الكتالوج إلى حاله قبل التعديل (أو يحذف ما أُضيف، أو يعيد ما حُذف) */
  restore_catalog_version: { Args: { p_version: number }; Returns: { op: "insert" | "update" | "delete"; table_name: string; row_key: string } };
  // </admin:catalog>
  // <admin:content>
  // </admin:content>
  // <admin:people>
  /** بحث العملاء بالجوال والاسم ورمز الطلب. الجوال مخفي جزئياً داخل القاعدة بلا view_full_phone */
  admin_customers_search: { Args: { p_query?: string | null; p_blocked?: boolean | null; p_limit?: number; p_offset?: number }; Returns: AdminCustomersPage };
  /** ملف العميل كاملاً: سياراته وعناوينه وطلباته وفواتيره ووثائقه وتقييماته وملاحظاته */
  admin_customer_file: { Args: { p_customer: string }; Returns: AdminCustomerFile };
  /** صف staff وصلاحياته معاً (حساب الدخول أنشأه الخادم بالمعرّف نفسه). للقائد وحده */
  admin_staff_create: {
    Args: { p_id: string; p_username: string; p_display_name: string; p_role: "supervisor" | "agent"; p_mfa_required: boolean; p_permissions: string[] };
    Returns: StaffRow;
  };
  /** يستبدل صلاحيات مشرف بالقابلة للمنح من القائمة، ويرجع المحفوظ */
  admin_staff_save_permissions: { Args: { p_staff: string; p_permissions: string[] }; Returns: string[] };
  /** تعطيل الحساب (ويُخرجه من كل الأجهزة) أو تفعيله. القائد الأخير لا يُعطَّل */
  admin_staff_set_active: { Args: { p_staff: string; p_active: boolean }; Returns: StaffRow };
  /** فرض تطبيق التحقق على الحساب أو رفعه (القائد مفروض عليه دائماً) */
  admin_staff_set_mfa_required: { Args: { p_staff: string; p_required: boolean }; Returns: StaffRow };
  /** بعد كلمة مرور مؤقتة جديدة: must_change_password ومسح الجلسات */
  admin_staff_after_password_reset: { Args: { p_staff: string }; Returns: StaffRow };
  /** أداء الموظفين من request_events بفاعلها خلال فترة. للقائد وحده */
  admin_staff_performance: { Args: { p_from?: string | null; p_to?: string | null }; Returns: AdminStaffPerformanceRow[] };
  // </admin:people>
  // <admin:accounting>
  /** كاش موظف في يوم (بتوقيت الرياض) كما يحسبه النظام: دفعات ناقص مستردات. غير كاشه للقائد وحده */
  cash_day_system: { Args: { p_day: string; p_staff?: string | null }; Returns: number };
  /** المشرف يرسل المعدود مقابل النظام (يُعاد قبل الاعتماد فقط) */
  cash_closing_submit: { Args: { p_day: string; p_counted: number; p_note?: string | null }; Returns: CashClosingsRow };
  /** القائد يعتمد الإغلاق ويثبّت رقم النظام لحظتها */
  cash_closing_approve: { Args: { p_closing: string }; Returns: CashClosingsRow };
  /** علامة «طوبق» لدفعة رابط يدوي (القائد) أو إزالتها */
  payment_reconcile: { Args: { p_payment: string; p_matched?: boolean }; Returns: PaymentsRow };
  /** الربح التقديري للقائد وحده: صف لكل طلب مدفوع في المدى */
  profit_report: { Args: { p_from: string; p_to: string }; Returns: ProfitReport };
  // </admin:accounting>
  // <admin:reports>
  /** يكتب مجموعة مفاتيح من settings دفعة واحدة بقيمها (بما فيها JSON null)، للقائد وحده، ويرجع المفاتيح المكتوبة */
  settings_save: { Args: { p_values: Json }; Returns: string[] };
  // </admin:reports>
  // <site:parts>
  /** توفر مخزون حائل للعميل: متوفر أو لا فقط (مفتاح «القطعة|الجودة»)، والغائب غير معروف. بلا كميات ولا تكلفة */
  part_hail_stock: { Args: { p_keys: Json }; Returns: Record<string, boolean> };
  // </site:parts>
  // <site:flows>
  public_slot_load: { Args: { p_from: string; p_to: string }; Returns: { date: string; time: string; alignment: number; electrical: number }[] };
  // </site:flows>
  // <site:orders>
  // </site:orders>
}

export type RpcName = keyof RpcFunctions;

/**
 * أسماء معاملات كل دالة RPC كما في القاعدة — اختبار src/lib/db/sql/rpc.test.ts يطابقها مع pg_proc،
 * والنوع يضمن أن كل اسم هنا معامل في RpcFunctions.
 */
export const RPC_ARGS = {
  resolve_price: ["p_item_type", "p_item_ref", "p_grade", "p_generation_id"],
  resolve_warranty: ["p_part_key", "p_grade"],
  public_setting: ["p_key"],
  quote_shipping: ["p_items", "p_city_id", "p_subtotal"],
  check_rate_limit: ["p_scope", "p_subject"],
  log_demand_gap: ["p_entry"],
  token_document: ["p_token"],
  token_document_photos: ["p_token"],
  token_invoice: ["p_token"],
  token_review: ["p_token"],
  submit_review: ["p_token", "p_review"],
  ensure_customer: ["p_name"],
  submit_order: ["payload"],
  customer_cancel: ["p_request", "p_reason"],
  customer_resume: ["p_request", "p_data"],
  customer_update_address: ["p_request", "p_address_id"],
  submit_return: ["p_request", "p_return"],
  arrival_check: ["p_request", "p_cartons_received", "p_ok", "p_note"],
  transition_request: ["p_request", "p_expected", "p_to", "p_reason"],
  force_request_stage: ["p_request", "p_expected", "p_to", "p_reason"],
  approve_request: ["p_request", "p_payment_type", "p_origin_id", "p_approved_date", "p_approved_time", "p_reservations", "p_expected"],
  mark_message_opened: ["p_request", "p_template_key", "p_body"],
  mark_payment_link_sent: ["p_request", "p_notification"],
  expire_payment: ["p_request"],
  confirm_payment: ["p_request", "p_method", "p_amount", "p_reference", "p_note"],
  refund_payment: ["p_request", "p_amount", "p_reason", "p_method", "p_reference"],
  issue_invoice: ["p_request"],
  issue_credit_note: ["p_invoice", "p_reason"],
  revoke_invoice_token: ["p_invoice"],
  set_price: ["p_item_type", "p_item_ref", "p_grade", "p_generation_id", "p_values"],
  set_cost: ["p_price_id", "p_cost"],
  apply_price_batch: ["p_rows"],
  price_request_resolve: ["p_price_request", "p_price", "p_scope", "p_warranty_months"],
  request_discount: ["p_request", "p_amount", "p_percent", "p_reason"],
  decide_discount: ["p_discount", "p_approve", "p_note"],
  add_request_items: ["p_request", "p_items"],
  set_customer_blocked: ["p_customer", "p_blocked", "p_reason"],
  create_shipment: ["p_request", "p_shipment"],
  record_shipment_event: ["p_shipment", "p_status", "p_at", "p_raw_status", "p_location", "p_source", "p_external_event_id", "p_force"],
  set_city_active: ["p_city", "p_active"],
  staff_login_failed: ["p_username", "p_user_agent", "p_ip"],
  staff_login_status: ["p_username"],
  staff_login_succeeded: ["p_user_agent", "p_ip"],
  staff_password_changed: ["p_staff"],
  staff_revoke_sessions: ["p_staff"],
  staff_sessions: ["p_staff"],
  is_staff: [],
  is_leader: [],
  has_permission: ["p"],
  show_prices: [],
  // إضافات وكلاء اللوحة: كل وكيل يكتب بين علامتيه فقط
  // <admin:orders>
  order_approve: ["p_request", "p_payment_type", "p_origin_id", "p_approved_date", "p_approved_time", "p_reservations", "p_expected"],
  order_item_unavailable: ["p_item", "p_expected"],
  order_item_restore: ["p_item", "p_expected"],
  order_request_data: ["p_request", "p_fields", "p_expected"],
  order_slot_load: ["p_date"],
  order_reschedule: ["p_request", "p_date", "p_time", "p_reason"],
  order_set_tow_band: ["p_request", "p_band"],
  order_set_tow_driver: ["p_request", "p_name", "p_phone", "p_plate"],
  order_margin_low: ["p_request"],
  // </admin:orders>
  // <admin:today>
  // </admin:today>
  // <admin:prices>
  set_model_price: ["p_item_type", "p_item_ref", "p_grade", "p_vehicle_slug", "p_values"],
  set_tow_bands: ["p_bands"],
  request_margin_alerts: ["p_request"],
  // </admin:prices>
  // <admin:excel>
  // </admin:excel>
  // <admin:shipping>
  carrier_claim_save: ["p_claim", "p_shipment", "p_data"],
  inventory_receive: ["p_lines", "p_shipment"],
  inventory_adjust: ["p_inventory", "p_qty"],
  return_progress: ["p_return", "p_data"],
  return_decide: ["p_return", "p_decision", "p_note", "p_shipping_borne_by"],
  return_refund: ["p_return", "p_amount", "p_method", "p_reference", "p_shipping_borne_by"],
  // </admin:shipping>
  // <admin:catalog>
  restore_catalog_version: ["p_version"],
  // </admin:catalog>
  // <admin:content>
  // </admin:content>
  // <admin:people>
  admin_customers_search: ["p_query", "p_blocked", "p_limit", "p_offset"],
  admin_customer_file: ["p_customer"],
  admin_staff_create: ["p_id", "p_username", "p_display_name", "p_role", "p_mfa_required", "p_permissions"],
  admin_staff_save_permissions: ["p_staff", "p_permissions"],
  admin_staff_set_active: ["p_staff", "p_active"],
  admin_staff_set_mfa_required: ["p_staff", "p_required"],
  admin_staff_after_password_reset: ["p_staff"],
  admin_staff_performance: ["p_from", "p_to"],
  // </admin:people>
  // <admin:accounting>
  cash_day_system: ["p_day", "p_staff"],
  cash_closing_submit: ["p_day", "p_counted", "p_note"],
  cash_closing_approve: ["p_closing"],
  payment_reconcile: ["p_payment", "p_matched"],
  profit_report: ["p_from", "p_to"],
  // </admin:accounting>
  // <admin:reports>
  settings_save: ["p_values"],
  // </admin:reports>
  // <site:parts>
  part_hail_stock: ["p_keys"],
  // </site:parts>
  // <site:flows>
  public_slot_load: ["p_from", "p_to"],
  // </site:flows>
  // <site:orders>
  // </site:orders>
} as const satisfies { readonly [K in RpcName]: readonly (keyof RpcFunctions[K]["Args"] & string)[] };
export type RpcArgs<N extends RpcName> = RpcFunctions[N]["Args"];
export type RpcReturns<N extends RpcName> = RpcFunctions[N]["Returns"];

/**
 * رسائل الأخطاء الثابتة من دوال القاعدة (message في خطأ PostgREST)، والواجهة تترجمها. رمز SQLSTATE:
 * 42501 forbidden/المنع · PT401 not_authenticated · PT404 not_found · PT429 rate_limited · الباقي P0001 أو 22023.
 */
export type DbErrorMessage =
  | "forbidden"
  | "invalid_entry"
  | "not_authenticated"
  | "not_found"
  | "rate_limited"
  | "stage_mismatch"
  | "same_stage"
  | "final"
  | "no_rule"
  | "use_dedicated_function"
  | "not_final"
  | "invalid_stage"
  | "condition_failed"
  | "reason_required"
  | "idempotency_key_required"
  | "idempotency_conflict"
  | "no_customer"
  | "customer_blocked"
  | "invalid_kind"
  | "name_required"
  | "consent_required"
  | "invalid_items"
  | "items_required"
  | "unknown_generation"
  | "services_required"
  | "unknown_service"
  | "problem_text_required"
  | "slot_required"
  | "invalid_slot"
  | "slot_full"
  | "invalid_quantity"
  | "item_not_allowed"
  | "unknown_item"
  | "grade_required"
  | "grade_not_allowed"
  | "invalid_item_type"
  | "item_unavailable"
  | "fulfillment_required"
  | "invalid_vin"
  | "unknown_media"
  | "local_delivery_disabled"
  | "delivery_disabled"
  | "city_required"
  | "city_unknown"
  | "city_inactive"
  | "empty"
  | "centre_only"
  | "not_shippable"
  | "carrier_approval"
  | "missing_box"
  | "unknown_part"
  | "address_city_mismatch"
  | "unknown_address"
  | "not_delivery"
  | "invalid_payment_type"
  | "delivery_requires_full"
  | "deposit_disabled"
  | "origin_required"
  | "invalid_reservations"
  | "reservations_need_hail"
  | "insufficient_stock"
  | "invalid_message"
  | "not_awaiting_payment"
  | "invalid_method"
  | "reference_required"
  | "cash_not_allowed_for_delivery"
  | "invalid_amount"
  | "duplicate_reference"
  | "refund_exceeds_paid"
  | "amount_exceeds_due"
  | "not_paid"
  | "already_credited"
  | "invalid_price"
  | "invalid_warranty"
  | "invalid_available"
  | "invalid_cost"
  | "invalid_values"
  | "invalid_rows"
  | "not_open"
  | "invalid_scope"
  | "no_generation"
  | "amount_or_percent"
  | "shipment_exists"
  | "origin_mismatch"
  | "unknown_carrier"
  | "carrier_required"
  | "invalid_lane"
  | "tracking_required"
  | "packages_required"
  | "package_weight_required"
  | "package_photos_required"
  | "event_time_required"
  | "invalid_source"
  | "shipment_transition_not_allowed"
  | "shipment_final"
  | "invalid_check"
  | "review_unavailable"
  | "invalid_review"
  | "invalid_rating"
  | "invalid_type"
  | "return_window_closed"
  | "installed_electrical_warranty_only"
  | "photos_required"
  | "account_inactive"
  | "account_locked"
  | "staff_account"
  | "phone_required"
  | "invalid_name"
  | "leader_only"
  | "last_leader"
  | "permission_not_grantable"
  | "grantee_not_supervisor"
  | "city_not_ready"
  // إضافات وكلاء اللوحة: كل وكيل يكتب بين علامتيه فقط
  // <admin:orders>
  | "item_not_active"
  // </admin:orders>
  // <admin:today>
  // </admin:today>
  // <admin:prices>
  | "unknown_vehicle"
  | "no_generations"
  | "invalid_tow_bands"
  | "tow_bands_overlap"
  // </admin:prices>
  // <admin:excel>
  // </admin:excel>
  // <admin:shipping>
  // </admin:shipping>
  // <admin:catalog>
  // </admin:catalog>
  // <admin:content>
  | "version_changed"
  | "policy_empty"
  | "not_restorable"
  // </admin:content>
  // <admin:people>
  | "duplicate_username"
  | "invalid_role"
  | "not_supervisor"
  | "cannot_disable_self"
  | "leader_mfa_required"
  // </admin:people>
  // <admin:accounting>
  | "invalid_day"
  | "closing_approved"
  // </admin:accounting>
  // <admin:reports>
  | "unknown_setting"
  // </admin:reports>
  // <site:parts>
  // </site:parts>
  // <site:flows>
  | "invalid_range"
  // </site:flows>
  // <site:orders>
  // </site:orders>
  ;
