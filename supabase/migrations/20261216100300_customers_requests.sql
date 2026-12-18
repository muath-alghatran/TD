-- العملاء والطلبات (docs/brief-v3.0.md §4.3 و§5.3، والملحقان أ وب): الطلب يبقى بشكل RequestRow في
-- src/lib/demo/types.ts وتُضاف أعمدة السلة والشحن والدفع، وعمود history يحل محله جدول request_events.
-- العميل لا يكتب في requests ولا request_items مباشرة: الكتابة بدوال (submit_order ...).

-- ===================================================================================
-- العملاء
-- ===================================================================================

create table public.customers (
  id uuid primary key references auth.users (id) on delete cascade,
  -- 05xxxxxxxx
  phone text not null unique check (phone ~ '^05[0-9]{8}$'),
  name text check (name is null or length(btrim(name)) between 1 and 60),
  blocked boolean not null default false,
  blocked_reason text,
  -- الموافقة على رسائل الطلب بوقتها ونصها (الملحق أ 5.2، والملحق ب 11)
  order_messages_consent_at timestamptz,
  order_messages_consent_text text,
  -- موافقة التسويق خانة منفصلة غير محددة مسبقاً
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

-- ملاحظات داخلية للموظفين فقط (جدول مستقل لأن RLS تحجب صفوفاً لا أعمدة)
create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  author uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index customer_notes_customer on public.customer_notes (customer_id, created_at desc);

-- «كراجي»
create table public.customer_vehicles (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  vehicle_slug text references public.vehicles (slug) on update cascade on delete set null,
  generation_id text references public.vehicle_generations (id) on update cascade on delete set null,
  year smallint check (year between 1950 and 2100),
  label text not null check (length(btrim(label)) between 1 and 120),
  vin text check (vin is null or vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  plate jsonb,
  nickname text check (nickname is null or length(nickname) <= 40),
  created_at timestamptz not null default now()
);
create index customer_vehicles_customer on public.customer_vehicles (customer_id);

-- العناوين (مواصفة الشحن البند 8): العنوان المختصر 4 حروف لاتينية ثم 4 أرقام بعد التطبيع
create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  recipient_name text not null check (length(btrim(recipient_name)) between 1 and 60),
  recipient_phone text not null check (recipient_phone ~ '^05[0-9]{8}$'),
  -- قيد المدينة يُضاف بعد إنشاء جدول cities
  city_id text not null,
  district text,
  street text,
  short_address text check (short_address is null or short_address ~ '^[A-Z]{4}[0-9]{4}$'),
  building_number text check (building_number is null or building_number ~ '^[0-9]{1,6}$'),
  additional_number text check (additional_number is null or additional_number ~ '^[0-9]{1,6}$'),
  postal_code text check (postal_code is null or postal_code ~ '^[0-9]{5}$'),
  notes text check (notes is null or length(notes) <= 300),
  lat numeric(9, 6) check (lat between -90 and 90),
  lng numeric(9, 6) check (lng between -180 and 180),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index addresses_customer on public.addresses (customer_id);
create unique index addresses_one_default on public.addresses (customer_id) where is_default;
create trigger addresses_updated_at before update on public.addresses
  for each row execute function public.set_updated_at();

-- السلة: بنود {item_type, item_ref, grade, quantity, vehicle: {vehicle_slug, generation_id, label}}
create table public.carts (
  customer_id uuid primary key references public.customers (id) on delete cascade,
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  updated_at timestamptz not null default now()
);
create trigger carts_updated_at before update on public.carts
  for each row execute function public.set_updated_at();

-- ===================================================================================
-- الطلبات
-- ===================================================================================

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  -- «TD-00042»: من العدّاد request_code بقيد فريد (لا بصمة المعرّف)
  code text not null unique check (code ~ '^TD-[0-9]{5,}$'),
  kind text not null check (kind in ('booking', 'keys', 'part', 'tasfiya', 'tow')),
  stage text not null default 'requested' check (stage in (
    'requested', 'awaiting_data', 'confirmed', 'paid', 'prep', 'install', 'ready', 'shipped', 'delivered', 'cancelled'
  )),
  -- حالة الدفع مستقلة عن المرحلة، و«انتهت مهلة الدفع» حالة دفع لا مرحلة (الملحق أ 7.1)
  payment_status text not null default 'unpaid' check (payment_status in (
    'unpaid', 'paid', 'refunded', 'partially_refunded', 'expired'
  )),
  customer_id uuid not null references public.customers (id) on delete restrict,
  -- من المتصفح: الضغطتان تُنشئان طلباً واحداً
  idempotency_key text unique check (idempotency_key is null or length(idempotency_key) between 8 and 100),

  customer_name text not null,
  customer_phone text not null check (customer_phone ~ '^05[0-9]{8}$'),

  vehicle_id uuid references public.customer_vehicles (id) on delete set null,
  vehicle_slug text,
  vehicle_label text not null default '',
  vehicle_generation_id text,

  service_key text not null,
  service_label text not null,
  problem_text text check (problem_text is null or length(problem_text) between 5 and 300),

  slot_date date,
  slot_time text check (slot_time is null or slot_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  notes text not null default '' check (length(notes) <= 1000),
  details jsonb not null default '[]' check (jsonb_typeof(details) = 'array'),

  -- الاعتماد
  approved_date date,
  approved_time text check (approved_time is null or approved_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  -- المبلغ المطلوب الآن بالهللة (كامل أو عربون أو كاش)، محسوب من البنود والرسوم
  amount integer check (amount >= 0),
  payment_type text check (payment_type in ('full', 'deposit', 'cash')),
  payment_confirmation text check (payment_confirmation in ('moyasar', 'cash', 'manual_link')),

  promise_days_min smallint,
  promise_days_max smallint,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  paid_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,

  -- السلة والشحن
  fulfillment text check (fulfillment in ('fit', 'pickup', 'ship', 'local')),
  city_id text,
  address_id uuid references public.addresses (id) on delete set null,
  -- مصدر واحد للطلب يختاره المشرف عند الاعتماد (القرار 11)
  origin_id text,
  invoice_id uuid,
  vin text check (vin is null or vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  istimara_media_id uuid references public.media (id) on delete set null,
  items_subtotal integer check (items_subtotal >= 0),
  -- null = «بعد التأكيد» أو لا شحن
  shipping_fee integer check (shipping_fee >= 0),
  total integer check (total >= 0),
  -- المنطقة والمسار والوزن المحتسب والطرود والحالة
  fee_basis jsonb,

  -- مهلة الرد (القرار 10): يتوقف العدّاد في awaiting_data
  submitted_at timestamptz not null default now(),
  paused_ms bigint not null default 0 check (paused_ms >= 0),
  awaiting_since timestamptz,
  -- ما ينقص في «بانتظار بيانات منك»: vin | address
  awaiting_fields text[],
  -- زر «أرسلتها» يبدأ مهلة الدفع
  payment_link_sent_at timestamptz,
  approved_by uuid references public.staff (id) on delete set null,
  approval_snapshot jsonb,
  deposit_percent smallint check (deposit_percent between 1 and 99),
  discount_amount integer check (discount_amount >= 0),
  -- قراءات الكشفية وصورها قبل «سلّم»: {electrical_readings, alignment_readings, photos}
  kashfiya jsonb,
  -- «تحتاج تدخل»: سبب مختصر أو null
  needs_attention text
);
create index requests_customer on public.requests (customer_id, created_at desc);
create index requests_stage on public.requests (stage, submitted_at);
create index requests_slot on public.requests (slot_date, slot_time) where slot_date is not null;
create trigger requests_updated_at before update on public.requests
  for each row execute function public.set_updated_at();

-- هل الطلب للمستخدم الحالي — للسياسات بلا RLS متداخلة
create or replace function public.owns_request(p_request uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.requests r where r.id = p_request and r.customer_id = auth.uid())
$$;

create table public.request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  sort smallint not null default 1,
  item_type text not null check (item_type in ('part', 'labor', 'key_set', 'tasfiya', 'tow', 'service')),
  item_ref text,
  label text not null,
  grade text references public.grades (key) on update cascade on delete restrict,
  quantity smallint not null default 1 check (quantity > 0),
  -- سيارة البند: {vehicle_slug, generation_id, label}
  vehicle jsonb,
  -- نسخة السعر وقت الإرسال، وتثبت عند الاعتماد (price_locked_at)
  unit_price integer check (unit_price >= 0),
  warranty_months smallint check (warranty_months >= 0),
  price_locked_at timestamptz,
  status text not null default 'active' check (status in ('active', 'unavailable', 'removed')),
  -- المطابقة لكل بند (الملحق ب 10.3)
  matched_by uuid references public.staff (id) on delete set null,
  matched_at timestamptz,
  part_number text,
  alternatives text[],
  brand text,
  created_at timestamptz not null default now()
);
create index request_items_request on public.request_items (request_id, sort);

alter table public.price_requests
  add constraint price_requests_request_fk foreign key (request_id) references public.requests (id) on delete cascade,
  add constraint price_requests_item_fk foreign key (request_item_id) references public.request_items (id) on delete cascade;

-- سعر الشراء وفاتورة المورد للقائد وحده (القرار 13)
create table public.request_item_costs (
  request_item_id uuid primary key references public.request_items (id) on delete cascade,
  purchase_cost integer check (purchase_cost >= 0),
  supplier_code text,
  supplier_invoice_media_id uuid references public.media (id) on delete set null,
  at timestamptz not null default now(),
  by uuid references public.staff (id) on delete set null
);

-- خدمات الحجز بترتيب اختيار العميل (كما في v2.1)
create table public.request_services (
  request_id uuid not null references public.requests (id) on delete cascade,
  sort smallint not null check (sort >= 1),
  -- null لخيار «أخرى»
  service_slug text references public.services (slug) on update cascade on delete set null,
  label text not null,
  primary key (request_id, sort)
);

create table public.request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  type text not null check (type in ('stage', 'payment', 'note', 'notification', 'shipment', 'price', 'discount', 'edit')),
  from_stage text,
  to_stage text,
  data jsonb,
  actor_type text not null check (actor_type in ('customer', 'staff', 'system')),
  actor_id uuid,
  at timestamptz not null default now(),
  late boolean not null default false
);
create index request_events_request on public.request_events (request_id, at);

create table public.request_notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  author uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index request_notes_request on public.request_notes (request_id, created_at);

-- جدول الانتقالات (الخطة §6): صفوف TRANSITIONS في src/lib/domain/transitions.ts حرفياً، صف لكل
-- (نوع، مصدر، هدف، صلاحية). kind null = كل الأنواع، وpermission «customer» = العميل نفسه على طلبه
-- (دالة الموقع بجلسته) وشروطه الإضافية مدموجة في requires.
create table public.stage_transitions (
  id integer generated always as identity primary key,
  kind text check (kind in ('booking', 'keys', 'part', 'tasfiya', 'tow')),
  from_stage text not null,
  to_stage text not null,
  permission text not null check (permission in ('customer', 'approve', 'confirm_payment', 'ship', 'cancel')),
  -- شروط مسماة: priced، paid، paid_or_cash، matched، shipment، ship، not_ship، onsite، unpaid
  requires text[] not null default '{}',
  constraint stage_transitions_unique unique nulls not distinct (kind, from_stage, to_stage, permission)
);

create table public.discount_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  amount integer check (amount > 0),
  percent smallint check (percent between 1 and 100),
  reason text not null check (length(btrim(reason)) between 3 and 300),
  status text not null default 'open' check (status in ('open', 'approved', 'rejected')),
  requested_by uuid references public.staff (id) on delete set null,
  decided_by uuid references public.staff (id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  at timestamptz not null default now(),
  check ((amount is null) <> (percent is null))
);
create index discount_requests_open on public.discount_requests (status, at) where status = 'open';

-- الطلب المفقود (src/lib/demand-gap.ts) — يُكتب في القاعدة بدل localStorage
create table public.demand_gap (
  id uuid primary key default gen_random_uuid(),
  oem_number text not null default '',
  part_name text not null default '',
  make text not null default '',
  model text not null default '',
  year smallint,
  city_name text not null default '',
  search_text text,
  reason text not null check (reason in ('no_result', 'unavailable', 'removed_item', 'out_of_scope', 'other')),
  customer_id uuid references public.customers (id) on delete set null,
  vehicle jsonb,
  query text,
  request_id uuid references public.requests (id) on delete set null,
  created_at timestamptz not null default now()
);
create index demand_gap_created on public.demand_gap (created_at desc);
