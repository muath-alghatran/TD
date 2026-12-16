-- الشحن (مواصفة الشحن البند 8 مع الملحقين أ وب، والخطة §2.7): المصادر والمناطق وشرائح الوزن والمدن
-- والناقلون والشحنات والكراتين والأحداث و«وصلت سليمة؟» ومخزون حائل والموردون ومهام المندوب.
-- كل البيانات فارغة: لا ناقلين ولا تكاليف ولا مناطق مخترعة. المدن الـ11 بأسمائها فقط في البذرة.

create table public.origins (
  id text primary key check (id ~ '^[a-z0-9_-]+$'),
  name text not null,
  city text not null,
  short_address text check (short_address is null or short_address ~ '^[A-Z]{4}[0-9]{4}$'),
  phone text,
  notes text,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.fee_zones (
  id text primary key check (id ~ '^[a-z0-9_-]+$'),
  name text not null,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

-- شرائح الوزن لكل منطقة: الشريحة = أصغر max_weight_kg يغطي الوزن المحتسب
create table public.shipping_rates (
  id uuid primary key default gen_random_uuid(),
  fee_zone_id text not null references public.fee_zones (id) on update cascade on delete cascade,
  lane text not null default 'parcel' check (lane in ('parcel', 'freight')),
  max_weight_kg numeric(8, 2) not null check (max_weight_kg > 0),
  -- بالهللة
  fee integer not null check (fee >= 0),
  effective_from date,
  updated_at timestamptz not null default now(),
  constraint shipping_rates_unique unique nulls not distinct (fee_zone_id, lane, max_weight_kg, effective_from)
);

create table public.cities (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name_ar text not null,
  name_en text,
  region text,
  kind text not null default 'city' check (kind in ('city', 'governorate')),
  is_remote boolean not null default false,
  trust_factor numeric(4, 3) check (trust_factor > 0 and trust_factor <= 1),
  fee_zone_id text references public.fee_zones (id) on update cascade on delete set null,
  -- {carrier_id: رمز المدينة عند الناقل}
  carrier_codes jsonb not null default '{}' check (jsonb_typeof(carrier_codes) = 'object'),
  -- {origin_id: door | branch | freight_office}
  delivery_method jsonb not null default '{}' check (jsonb_typeof(delivery_method) = 'object'),
  active boolean not null default false,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.city_lanes (
  city_id text not null references public.cities (id) on update cascade on delete cascade,
  origin_id text not null references public.origins (id) on update cascade on delete cascade,
  ship_days_min smallint check (ship_days_min >= 0),
  ship_days_max smallint check (ship_days_max >= 0),
  updated_at timestamptz not null default now(),
  primary key (city_id, origin_id),
  check (ship_days_min is null or ship_days_max is null or ship_days_min <= ship_days_max)
);

create table public.carriers (
  id text primary key check (id ~ '^[a-z0-9_-]+$'),
  name text not null,
  kind text not null check (kind in ('platform', 'direct', 'freight', 'local')),
  active boolean not null default false,
  volumetric_divisor integer check (volumetric_divisor > 0),
  tracking_url_template text,
  status_map jsonb not null default '{}' check (jsonb_typeof(status_map) = 'object'),
  -- بطاقة الناقل من عقده: حد المسؤولية، نسبة التأمين، مهلتا المطالبة، المحاولات، مدة الحفظ، رسم الإرجاع،
  -- حد الوزن، أطول ضلع، خطوة التقريب، الخدمة البرية (الملحق ب 6.6) — فارغة حتى يعبّيها المالك
  card jsonb not null default '{}' check (jsonb_typeof(card) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.carrier_pickups (
  carrier_id text not null references public.carriers (id) on update cascade on delete cascade,
  origin_id text not null references public.origins (id) on update cascade on delete cascade,
  pickup_time time not null,
  handover text not null default 'pickup' check (handover in ('pickup', 'dropoff')),
  updated_at timestamptz not null default now(),
  primary key (carrier_id, origin_id)
);

-- لا تُفعّل مدينة بلا منطقة رسوم ورمز ناقل وموعد استلام لذلك الناقل من مصدر واحد على الأقل
create or replace function public.city_ready(p_city text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from public.cities c
    cross join lateral jsonb_each_text(c.carrier_codes) as cc(carrier_id, code)
    join public.carrier_pickups cp on cp.carrier_id = cc.carrier_id
    where c.id = p_city
      and c.fee_zone_id is not null
      and length(btrim(cc.code)) > 0
  )
$$;

create or replace function public.cities_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.active and (tg_op = 'INSERT' or not old.active
       or new.fee_zone_id is distinct from old.fee_zone_id or new.carrier_codes is distinct from old.carrier_codes) then
    if new.fee_zone_id is null or not exists (
      select 1
      from jsonb_each_text(new.carrier_codes) as cc(carrier_id, code)
      join public.carrier_pickups cp on cp.carrier_id = cc.carrier_id
      where length(btrim(cc.code)) > 0
    ) then
      raise exception 'city_not_ready' using errcode = 'check_violation',
        detail = 'fee zone, carrier code and a carrier pickup time are required';
    end if;
  end if;
  return new;
end
$$;
create trigger cities_guard before insert or update on public.cities
  for each row execute function public.cities_guard();

alter table public.addresses
  add constraint addresses_city_fk foreign key (city_id) references public.cities (id) on update cascade on delete restrict;
alter table public.requests
  add constraint requests_city_fk foreign key (city_id) references public.cities (id) on update cascade on delete restrict,
  add constraint requests_origin_fk foreign key (origin_id) references public.origins (id) on update cascade on delete restrict;

-- ===================================================================================
-- الشحنات
-- ===================================================================================

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.requests (id) on delete restrict,
  -- customer: عميل · restock: تموين · order_supply: توريد لطلب · return: إرجاع · reship: إعادة شحن
  kind text not null default 'customer' check (kind in ('customer', 'restock', 'order_supply', 'return', 'reship')),
  origin_id text not null references public.origins (id) on update cascade on delete restrict,
  carrier_id text references public.carriers (id) on update cascade on delete restrict,
  -- يدوي في نسخة الافتتاح إن لم يُعرّف الناقل
  carrier_name text,
  lane text not null default 'parcel' check (lane in ('parcel', 'freight')),
  status text not null default 'created' check (status in (
    'created', 'picked_up', 'in_transit', 'out_for_delivery', 'at_pickup_point', 'delivered', 'failed', 'returned', 'lost'
  )),
  -- وقت الناقل للحدث الذي وضع الحالة الحالية (null قبل أي حدث): الحدث الأقدم منه late
  status_at timestamptz,
  tracking_number text,
  tracking_url text,
  label_url text,
  carrier_ref text,
  transport_doc_no text,
  freight_office text,
  declared_value integer check (declared_value >= 0),
  chargeable_weight_g integer check (chargeable_weight_g >= 0),
  billed_weight_g integer check (billed_weight_g >= 0),
  expected_at timestamptz,
  last_checked_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  pod_url text,
  created_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind in ('restock', 'return') or request_id is not null),
  check (carrier_id is not null or carrier_name is not null)
);
create unique index shipments_tracking_unique on public.shipments (coalesce(carrier_id, lower(carrier_name)), tracking_number)
  where tracking_number is not null;
create index shipments_request on public.shipments (request_id);
create index shipments_status on public.shipments (status, last_checked_at);
create trigger shipments_updated_at before update on public.shipments
  for each row execute function public.set_updated_at();

alter table public.returns
  add constraint returns_shipment_fk foreign key (return_shipment_id) references public.shipments (id) on delete set null;

-- تكلفة الشحنة للقائد وحده
create table public.shipment_costs (
  shipment_id uuid primary key references public.shipments (id) on delete cascade,
  cost integer not null check (cost >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id) on delete set null
);

-- الكراتين: الوزن والصور الثلاث إلزامية (القطعة، والقطعة داخل الكرتون بحشوها، والكرتون مغلقاً)
create table public.shipment_packages (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  box_label text,
  length_cm numeric(6, 1) check (length_cm > 0),
  width_cm numeric(6, 1) check (width_cm > 0),
  height_cm numeric(6, 1) check (height_cm > 0),
  weight_g integer not null check (weight_g > 0),
  photo_part_media_id uuid not null references public.media (id) on delete restrict,
  photo_inside_media_id uuid not null references public.media (id) on delete restrict,
  photo_closed_media_id uuid not null references public.media (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index shipment_packages_shipment on public.shipment_packages (shipment_id);

create table public.shipment_items (
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  request_item_id uuid not null references public.request_items (id) on delete restrict,
  package_id uuid references public.shipment_packages (id) on delete set null,
  quantity smallint not null default 1 check (quantity > 0),
  primary key (shipment_id, request_item_id)
);

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  -- وقت الحدث عند الناقل
  at timestamptz not null,
  raw_status text,
  -- null = حالة ناقل غير معروفة: تُحفظ خاماً وتُنبّه
  status text check (status in (
    'created', 'picked_up', 'in_transit', 'out_for_delivery', 'at_pickup_point', 'delivered', 'failed', 'returned', 'lost'
  )),
  location text,
  source text not null default 'manual' check (source in ('webhook', 'poll', 'manual')),
  external_event_id text unique,
  -- الأقدم من آخر حالة مسجلة يُحفظ ولا يغيّرها
  late boolean not null default false,
  recorded_at timestamptz not null default now(),
  actor uuid references public.staff (id) on delete set null
);
create index shipment_events_shipment on public.shipment_events (shipment_id, at);

-- «وصلت سليمة؟»: الناقص يفتح «تحتاج تدخل» ولا يُغلق الطلب
create table public.arrival_checks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  cartons_received smallint not null check (cartons_received >= 0),
  cartons_expected smallint not null check (cartons_expected >= 0),
  ok boolean not null,
  note text check (note is null or length(note) <= 500),
  actor_type text not null default 'customer' check (actor_type in ('customer', 'staff')),
  at timestamptz not null default now()
);
create index arrival_checks_request on public.arrival_checks (request_id, at);

-- ===================================================================================
-- مخزون حائل والموردون ومهام المندوب (المرحلة ب: الجداول جاهزة الآن)
-- ===================================================================================

create table public.suppliers (
  code text primary key check (code ~ '^[A-Za-z0-9_-]+$'),
  name text not null,
  return_terms text,
  warranty_terms text,
  updated_at timestamptz not null default now()
);

-- أعمدة docs/data/inventory_pricing.csv بلا التكلفة (بيانات الملف عينات قديمة لا تُعبّأ)
create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  part_key text references public.part_types (key) on update cascade on delete set null,
  grade text references public.grades (key) on update cascade on delete restrict,
  name text not null,
  supplier_code text references public.suppliers (code) on update cascade on delete set null,
  qty_hail integer not null default 0 check (qty_hail >= 0),
  qty_reserved integer not null default 0 check (qty_reserved >= 0),
  qty_agent integer check (qty_agent >= 0),
  available boolean not null default true,
  updated_at timestamptz not null default now(),
  check (qty_reserved <= qty_hail)
);
create index inventory_part on public.inventory (part_key, grade);
create trigger inventory_updated_at before update on public.inventory
  for each row execute function public.set_updated_at();

create table public.inventory_costs (
  inventory_id uuid primary key references public.inventory (id) on delete cascade,
  cost integer not null check (cost >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id) on delete set null
);

create table public.inventory_moves (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.inventory (id) on delete cascade,
  qty integer not null check (qty <> 0),
  reason text not null check (reason in ('reserve', 'release', 'commit', 'restock_receive', 'return_restock', 'adjust')),
  request_id uuid references public.requests (id) on delete set null,
  request_item_id uuid references public.request_items (id) on delete set null,
  shipment_id uuid references public.shipments (id) on delete set null,
  at timestamptz not null default now(),
  actor uuid references public.staff (id) on delete set null
);
create index inventory_moves_inventory on public.inventory_moves (inventory_id, at);
create index inventory_moves_request on public.inventory_moves (request_id);

create table public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.requests (id) on delete cascade,
  request_item_id uuid references public.request_items (id) on delete cascade,
  agent_id uuid references public.staff (id) on delete set null,
  supplier_code text references public.suppliers (code) on update cascade on delete set null,
  part_number text,
  grade text references public.grades (key) on update cascade on delete restrict,
  quantity smallint not null default 1 check (quantity > 0),
  status text not null default 'open' check (status in (
    'open', 'awaiting_reply', 'priced', 'purchased', 'packed', 'handed_over', 'cancelled'
  )),
  brand text,
  photo_media_ids uuid[] not null default '{}',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger agent_tasks_updated_at before update on public.agent_tasks
  for each row execute function public.set_updated_at();

-- سعر المندوب وفاتورة المورد للقائد وحده (القرار 13)
create table public.agent_task_costs (
  agent_task_id uuid primary key references public.agent_tasks (id) on delete cascade,
  purchase_cost integer check (purchase_cost >= 0),
  supplier_invoice_media_id uuid references public.media (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id) on delete set null
);

-- updated_at وسجل النشاط لجداول القائد
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('origins', array['id'], true),
      ('fee_zones', array['id'], true),
      ('shipping_rates', array['id'], true),
      ('cities', array['id'], true),
      ('city_lanes', array['city_id', 'origin_id'], true),
      ('carriers', array['id'], true),
      ('carrier_pickups', array['carrier_id', 'origin_id'], true),
      ('suppliers', array['code'], true),
      ('shipment_costs', array['shipment_id'], true),
      ('inventory_costs', array['inventory_id'], true),
      ('agent_task_costs', array['agent_task_id'], true),
      ('inventory', array['id'], false),
      ('shipments', array['id'], false)
    ) as x(name, keys, with_updated_at)
  loop
    if t.with_updated_at then
      execute format(
        'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
        t.name || '_updated_at', t.name
      );
    end if;
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row(%s)',
      t.name || '_audit', t.name, (select string_agg(quote_literal(k), ', ') from unnest(t.keys) as k)
    );
  end loop;
end
$$;
