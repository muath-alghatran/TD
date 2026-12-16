-- الأسعار (docs/brief-v3.0.md القرارات 3 و4 و5 و13، و§5.4): القائد وحده يكتب، والكتابة كلها بدوال
-- (set_price وset_cost وapply_price_batch وprice_request_resolve) فيُسجَّل كل تغيير في price_history.
-- التكلفة (سعر الشراء) في جدول مستقل للقائد وحده، لأن RLS تحجب صفوفاً لا أعمدة.
--
-- قاعدة السعر (نفسها في src/lib/domain/pricing.ts): سعر الجيل المخصص إذا كان صفه موجوداً وسعره
-- غير null، وإلا السعر العام (generation_id null)، وإلا null («السعر بعد التأكيد»).

create table public.prices (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('part', 'labor', 'key_set', 'tasfiya', 'tow')),
  -- part_key، أو slug الخدمة، أو id الطقم، أو slug التصفية، أو مفتاح شريحة السطحة
  item_ref text not null check (length(item_ref) between 1 and 120),
  -- agency | first، وnull لما بلا جودة
  grade text references public.grades (key) on update cascade on delete restrict,
  -- null = السعر العام. الجيل لا يُحذف وعليه سعر (لا يمس المشرف الأسعار بحذف جيل)
  generation_id text references public.vehicle_generations (id) on update cascade on delete restrict,
  -- بالهللة شامل كل شيء، وnull = لا سعر
  price integer check (price >= 0),
  warranty_months smallint check (warranty_months >= 0),
  available boolean,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id) on delete set null,
  constraint prices_item_key unique nulls not distinct (item_type, item_ref, grade, generation_id)
);
create index prices_lookup on public.prices (item_type, item_ref, grade);

create table public.price_costs (
  price_id uuid primary key references public.prices (id) on delete cascade,
  cost integer not null check (cost >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id) on delete set null
);

create table public.price_history (
  id bigint generated always as identity primary key,
  item_type text not null,
  item_ref text not null,
  grade text,
  generation_id text,
  field text not null check (field in ('price', 'warranty_months', 'available', 'cost')),
  old_value jsonb,
  new_value jsonb,
  source text not null default 'manual' check (source in ('manual', 'excel', 'price_request')),
  batch_id uuid,
  actor uuid,
  at timestamptz not null default now()
);
create index price_history_item on public.price_history (item_type, item_ref, at desc);
create index price_history_batch on public.price_history (batch_id) where batch_id is not null;

create table public.price_requests (
  id uuid primary key default gen_random_uuid(),
  -- الطلب والبند يُضاف قيدهما بعد إنشاء جدوليهما
  request_id uuid not null,
  request_item_id uuid,
  -- shipping = «طلب تسعير شحن» لطلب توصيل بلا شريحة تغطيه (الملحق ب 5.3)
  item_type text not null check (item_type in ('part', 'labor', 'key_set', 'tasfiya', 'tow', 'shipping')),
  item_ref text,
  grade text,
  generation_id text,
  status text not null default 'open' check (status in ('open', 'priced', 'cancelled')),
  created_at timestamptz not null default now(),
  priced_at timestamptz,
  priced_by uuid references public.staff (id) on delete set null,
  -- generation: لهذه السيارة · general: عام · request: لهذا الطلب فقط بلا حفظ
  priced_scope text check (priced_scope in ('generation', 'general', 'request'))
);
create index price_requests_open on public.price_requests (status, created_at) where status = 'open';
create index price_requests_request on public.price_requests (request_id);

-- نتيجة قاعدة السعر
create type public.resolved_price as (
  price integer,
  warranty_months smallint,
  available boolean,
  -- generation | general | null
  scope text,
  price_id uuid
);

-- مدة الضمان من جدول الضمان لفئة القطعة وجودتها (للقطع فقط)
create or replace function public.resolve_warranty(p_part_key text, p_grade text) returns smallint
language sql stable as $$
  select w.months
  from public.part_types t
  join public.warranty_rules w on w.category_key = t.category_key and w.grade_key = p_grade
  where t.key = p_part_key
$$;

-- السعر المعروض: بصلاحية المستدعي (RLS)، فالزائر لا يرى سعراً إذا أطفأ القائد «إظهار الأسعار».
-- نفس resolvePrice وresolveWarranty في src/lib/domain/pricing.ts:
--   الصف المختار = صف الجيل إن كان سعره غير null، وإلا الصف العام إن كان سعره غير null، وإلا لا صف.
--   price وavailable وprice_id من الصف المختار (null بلا صف) · scope = generation | general | null
--   warranty_months = ضمان الصف المختار، وإلا جدول الضمان لفئة القطعة وجودتها، وإلا null
create or replace function public.resolve_price(
  p_item_type text,
  p_item_ref text,
  p_grade text default null,
  p_generation_id text default null
) returns public.resolved_price
language sql stable as $$
  with gen as (
    select p.* from public.prices p
    where p_generation_id is not null
      and p.item_type = p_item_type and p.item_ref = p_item_ref
      and p.grade is not distinct from p_grade and p.generation_id = p_generation_id
      and p.price is not null
  ),
  general as (
    select p.* from public.prices p
    where p.item_type = p_item_type and p.item_ref = p_item_ref
      and p.grade is not distinct from p_grade and p.generation_id is null
      and p.price is not null
  ),
  chosen as (
    select *, 'generation'::text as scope from gen
    union all
    select *, 'general'::text as scope from general where not exists (select 1 from gen)
  )
  select row(
    (select price from chosen),
    coalesce(
      (select warranty_months from chosen),
      case when p_item_type = 'part' and p_grade is not null then public.resolve_warranty(p_item_ref, p_grade) end
    ),
    (select available from chosen),
    (select scope from chosen),
    (select id from chosen)
  )::public.resolved_price
$$;
