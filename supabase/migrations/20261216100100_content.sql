-- المحتوى (docs/brief-v3.0.md §3 و§5.6): كل جداول src/data بنفس الأسماء والأعمدة، يعبّئها
-- supabase/seed.sql المولّد بالأمر npx tsx scripts/db/build-seed.ts. ومعها:
--   - أعمدة الشحن الجديدة في part_types (الملحق أ البند 4 و8، والملحق ب 10.6).
--   - policies (السياسات بحالتي «مسودة» و«معتمدة») وcontent_versions (كل تعديل بنسخته السابقة).
--   - sort في الجداول التي ترتيبها في الملف ترتيب مصفوفة (vehicles وvehicle_generations وkey_sets ...).
-- الأسعار ليست هنا: جدول prices في الترحيل التالي هو المصدر الوحيد. أعمدة السعر القديمة في
-- key_sets وtasfiya_offers باقية بشكلها وتبقى فارغة بقيد.

-- ===================================================================================
-- نسخ المحتوى
-- ===================================================================================

create table public.content_versions (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_key text not null,
  before jsonb,
  after jsonb,
  actor uuid,
  at timestamptz not null default now()
);
create index content_versions_row on public.content_versions (table_name, row_key, at desc);

-- محفّز المحتوى: نسخة في content_versions وسطر في سجل النشاط. وسائطه أعمدة المفتاح
create or replace function public.track_content_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_before jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_after jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_after, v_before);
  v_key text;
begin
  if current_setting('td.seeding', true) = 'on' then
    return null;
  end if;
  if tg_op = 'UPDATE' and (v_before - 'updated_at') = (v_after - 'updated_at') then
    return null;
  end if;
  select string_agg(v_row ->> tg_argv[k], ':' order by k) into v_key
  from generate_series(0, tg_nargs - 1) as k;
  insert into public.content_versions (table_name, row_key, before, after, actor)
  values (tg_table_name, coalesce(v_key, ''), v_before, v_after, auth.uid());
  perform public.log_activity('content.' || lower(tg_op), tg_table_name, v_key, v_before, v_after);
  return null;
end
$$;

-- ===================================================================================
-- المركز (صف واحد) — src/data/site.ts
-- ===================================================================================

create table public.site (
  id smallint primary key default 1 check (id = 1),
  name_ar text not null,
  name_en text not null,
  code text not null,
  legal_name text not null,
  unified_number text not null,
  city text not null,
  whatsapp text not null,
  phone_e164 text not null,
  phone_display text not null,
  map_url text not null,
  address text,
  vat_inclusive boolean,
  business_platform_id text,
  municipal_license text,
  closed_weekdays smallint[] not null default '{5}',
  opening_periods jsonb not null default '[]',
  reply_within_hours smallint not null default 12,
  tow_policy text not null,
  tow_scope text not null,
  tow_excludes text not null,
  updated_at timestamptz not null default now()
);

-- ===================================================================================
-- القطع — part_systems وpart_categories وpart_types وsearch_aliases
-- ===================================================================================

create table public.part_systems (
  key text primary key,
  name text not null,
  hint text not null,
  icon text not null,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.part_categories (
  key text primary key,
  -- null = الفئة خارج المتجر
  system text references public.part_systems (key) on update cascade on delete restrict,
  name text not null,
  published boolean not null default false,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

-- كلمات خارج النطاق (OUT_OF_SCOPE_TERMS في src/data/part-categories.ts) — للبحث فقط
create table public.out_of_scope_terms (
  term text primary key check (length(btrim(term)) >= 1),
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.grades (
  key text primary key,
  name text not null,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.services (
  slug text primary key,
  specialty text not null check (specialty in ('alignment', 'electrical')),
  name text not null,
  hint text not null,
  icon text not null,
  sort integer not null default 0,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.diagram_zones (
  id text primary key,
  n smallint not null unique,
  layer text not null references public.part_systems (key) on update cascade on delete restrict,
  name text not null,
  -- مفاتيح part_types بترتيب عرضها
  parts text[] not null default '{}',
  booking_service text references public.services (slug) on update cascade on delete set null,
  updated_at timestamptz not null default now()
);

create table public.part_types (
  key text primary key,
  category_key text not null references public.part_categories (key) on update cascade on delete restrict,
  system text references public.part_systems (key) on update cascade on delete restrict,
  name text not null,
  synonyms text[] not null default '{}',
  common boolean not null default false,
  zone_id text references public.diagram_zones (id) on update cascade on delete set null,
  near_zone_id text references public.diagram_zones (id) on update cascade on delete set null,
  glyph text,
  image_url text,
  published boolean not null default false,
  scope_note text check (scope_note in ('inside_engine', 'inside_gearbox', 'body', 'borderline')),
  sort integer not null default 0,
  -- الشحن (الملحق أ البند 4 و8): الكرتون الافتراضي {l, w, h بالسنتيمتر، weight_kg} أو null
  default_box jsonb check (
    default_box is null or (
      jsonb_typeof(default_box) = 'object'
      and jsonb_typeof(default_box -> 'l') = 'number' and (default_box ->> 'l')::numeric > 0
      and jsonb_typeof(default_box -> 'w') = 'number' and (default_box ->> 'w')::numeric > 0
      and jsonb_typeof(default_box -> 'h') = 'number' and (default_box ->> 'h')::numeric > 0
      and jsonb_typeof(default_box -> 'weight_kg') = 'number' and (default_box ->> 'weight_kg')::numeric > 0
    )
  ),
  -- ship: طرد أو نقل مدن بالوزن · ground_only: خدمة برية · freight: نقل مدن دائماً · centre_only: لا يُشحن
  ship_policy text not null default 'ship' check (ship_policy in ('ship', 'ground_only', 'freight', 'centre_only')),
  separate_carton boolean not null default false,
  -- يُشحن بعد موافقة الناقل الكتابية فقط: يبقى التوصيل ممنوعاً حتى يرفع القائد العلامة
  carrier_approval_required boolean not null default false,
  -- معفى من رقم الهيكل في التوصيل (الملحق ب 16.3)
  vin_exempt boolean not null default false,
  updated_at timestamptz not null default now()
);
create index part_types_category on public.part_types (category_key, sort);

-- أعمدة الشحن للقائد وحده (الرسوم وأهلية الشحن من قراره)
create or replace function public.part_types_guard() returns trigger
language plpgsql as $$
begin
  if public.is_end_user() and not public.is_leader() then
    if tg_op = 'INSERT' then
      if new.default_box is not null or new.ship_policy <> 'ship' or new.separate_carton
         or new.carrier_approval_required or new.vin_exempt then
        raise exception 'leader_only' using errcode = 'insufficient_privilege', detail = 'part_types shipping columns';
      end if;
    elsif new.default_box is distinct from old.default_box
       or new.ship_policy is distinct from old.ship_policy
       or new.separate_carton is distinct from old.separate_carton
       or new.carrier_approval_required is distinct from old.carrier_approval_required
       or new.vin_exempt is distinct from old.vin_exempt then
      raise exception 'leader_only' using errcode = 'insufficient_privilege', detail = 'part_types shipping columns';
    end if;
  end if;
  return new;
end
$$;
create trigger part_types_guard before insert or update on public.part_types
  for each row execute function public.part_types_guard();

create table public.search_aliases (
  term text primary key,
  target_kind text not null check (target_kind in ('system', 'category', 'link')),
  target text not null,
  label text,
  hint text,
  -- كلمة لا تظهر مكتوبة في الواجهة ولا يردّدها الموقع
  hidden boolean not null default false,
  sort integer not null default 0,
  updated_at timestamptz not null default now(),
  check (target_kind <> 'link' or target like '/%')
);

create table public.warranty_rules (
  category_key text not null references public.part_categories (key) on update cascade on delete cascade,
  grade_key text not null references public.grades (key) on update cascade on delete cascade,
  -- null = لم تُحدَّد بعد
  months smallint check (months >= 0),
  updated_at timestamptz not null default now(),
  primary key (category_key, grade_key)
);

-- ===================================================================================
-- السيارات — vehicles وvehicle_generations وvehicle_images وkey_sets
-- ===================================================================================

create table public.vehicles (
  slug text primary key,
  brand_ar text not null,
  model_ar text not null,
  brand_en text not null,
  model_en text not null,
  priority text not null check (priority in ('A', 'B', 'C')),
  body text not null,
  enabled boolean not null default false,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.vehicle_generations (
  id text primary key,
  vehicle_slug text not null references public.vehicles (slug) on update cascade on delete restrict,
  code text,
  label text not null,
  year_from smallint,
  year_to smallint,
  body text not null,
  verified boolean not null default false,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);
create index vehicle_generations_vehicle on public.vehicle_generations (vehicle_slug, sort);

create table public.vehicle_images (
  generation_id text primary key references public.vehicle_generations (id) on update cascade on delete cascade,
  image_url text not null,
  alt text not null check (length(btrim(alt)) >= 1),
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.key_sets (
  id text primary key,
  generation_id text not null references public.vehicle_generations (id) on update cascade on delete restrict,
  key_type text not null check (key_type in ('smart', 'remote')),
  name text not null,
  image_url text,
  -- السعر والضمان في جدول prices (item_type = 'key_set'): العمودان باقيان بشكلهما وفارغان دائماً
  price integer check (price is null),
  warranty_months smallint check (warranty_months is null),
  published boolean not null default true,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);
create index key_sets_generation on public.key_sets (generation_id, sort);

-- ===================================================================================
-- الحجز والتصفية
-- ===================================================================================

create table public.tasfiya_offers (
  slug text primary key,
  title text not null,
  vehicle_slug text not null references public.vehicles (slug) on update cascade on delete restrict,
  year_from smallint not null,
  year_to smallint not null,
  -- السعر في جدول prices (item_type = 'tasfiya' لكل جودة): يبقى بشكله وقيمه فارغة دائماً
  prices jsonb not null default '{"agency": null, "first": null}'
    check (jsonb_typeof(prices) = 'object' and not jsonb_path_exists(prices, '$.* ? (@ != null)')),
  published boolean not null default true,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.tasfiya_parts (
  key text primary key,
  name text not null,
  note text not null,
  category_key text not null references public.part_categories (key) on update cascade on delete restrict,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.tasfiya_steps (
  n smallint primary key,
  text text not null,
  updated_at timestamptz not null default now()
);

create table public.booking_rules (
  id smallint primary key default 1 check (id = 1),
  closed_weekdays smallint[] not null default '{5}',
  week_starts_on smallint not null default 6 check (week_starts_on between 0 and 6),
  window_months smallint not null default 3 check (window_months between 1 and 24),
  min_lead_days smallint not null default 1 check (min_lead_days between 0 and 60),
  updated_at timestamptz not null default now()
);

create table public.booking_periods (
  key text primary key,
  name text not null,
  "from" text not null check ("from" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  "to" text not null check ("to" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  -- مواعيد الوصول «HH:MM»
  slots text[] not null default '{}',
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ===================================================================================
-- «وش تحس في سيارتك؟» والأسئلة والسياسات والرسائل
-- ===================================================================================

create table public.symptoms (
  id text primary key,
  text text not null,
  specialty text not null check (specialty in ('alignment', 'electrical')),
  service_slug text not null references public.services (slug) on update cascade on delete restrict,
  urgency text not null check (urgency in ('normal', 'soon', 'now')),
  note text not null,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.dash_lights (
  id text primary key,
  name text not null,
  color text not null check (color in ('red', 'yellow')),
  meaning text not null,
  action text not null,
  service_slug text references public.services (slug) on update cascade on delete set null,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.faq (
  id text primary key,
  scopes text[] not null default '{}',
  q text not null,
  a text not null,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

-- السياسات: body فارغ = تبقى صفحتها الحالية في الكود بعلامة «مسودة» حتى يكتب المالك نصها
create table public.policies (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  body text,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  version integer not null default 1 check (version >= 1),
  approved_at timestamptz,
  approved_by uuid references public.staff (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- اعتماد السياسة للقائد، وأي تعديل في نصها يرجعها «مسودة» بنسخة جديدة
create or replace function public.policies_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'approved' and public.is_end_user() and not public.is_leader() then
      raise exception 'leader_only' using errcode = 'insufficient_privilege', detail = 'policy approval';
    end if;
    if new.status = 'approved' then
      new.approved_at := coalesce(new.approved_at, now());
      new.approved_by := coalesce(new.approved_by, auth.uid());
    end if;
    return new;
  end if;
  if new.title is distinct from old.title or new.body is distinct from old.body then
    new.version := old.version + 1;
    if old.status = 'approved' and new.status = 'approved' then
      new.status := 'draft';
    end if;
  end if;
  if new.status = 'approved' and (old.status <> 'approved' or new.version <> old.version) then
    if public.is_end_user() and not public.is_leader() then
      raise exception 'leader_only' using errcode = 'insufficient_privilege', detail = 'policy approval';
    end if;
    new.approved_at := now();
    new.approved_by := auth.uid();
  elsif new.status = 'draft' then
    new.approved_at := null;
    new.approved_by := null;
  end if;
  return new;
end
$$;
create trigger policies_guard before insert or update on public.policies
  for each row execute function public.policies_guard();

create table public.message_templates (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  name text not null,
  body text not null,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ===================================================================================
-- updated_at ونسخ المحتوى لكل جدول
-- ===================================================================================

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('site', array['id']),
      ('part_systems', array['key']),
      ('part_categories', array['key']),
      ('out_of_scope_terms', array['term']),
      ('grades', array['key']),
      ('services', array['slug']),
      ('diagram_zones', array['id']),
      ('part_types', array['key']),
      ('search_aliases', array['term']),
      ('warranty_rules', array['category_key', 'grade_key']),
      ('vehicles', array['slug']),
      ('vehicle_generations', array['id']),
      ('vehicle_images', array['generation_id']),
      ('key_sets', array['id']),
      ('tasfiya_offers', array['slug']),
      ('tasfiya_parts', array['key']),
      ('tasfiya_steps', array['n']),
      ('booking_rules', array['id']),
      ('booking_periods', array['key']),
      ('symptoms', array['id']),
      ('dash_lights', array['id']),
      ('faq', array['id']),
      ('policies', array['slug']),
      ('message_templates', array['key'])
    ) as x(name, keys)
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t.name || '_updated_at', t.name
    );
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.track_content_change(%s)',
      t.name || '_versions', t.name, (select string_agg(quote_literal(k), ', ') from unnest(t.keys) as k)
    );
  end loop;
end
$$;

-- ===================================================================================
-- الإعدادات ← جدول site: بيانات المركز والدوام في الإعدادات (§5.11)، وجدول site يبقى مطابقاً لها
-- ===================================================================================

create or replace function public.sync_site_from_settings() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v jsonb := new.value;
begin
  if new.key = 'center' and jsonb_typeof(v) = 'object' then
    update public.site set
      name_ar = coalesce(v ->> 'name_ar', name_ar),
      name_en = coalesce(v ->> 'name_en', name_en),
      legal_name = coalesce(v ->> 'legal_name', legal_name),
      unified_number = coalesce(v ->> 'unified_number', unified_number),
      city = coalesce(v ->> 'city', city),
      whatsapp = coalesce(v ->> 'whatsapp', whatsapp),
      phone_e164 = coalesce(v ->> 'phone_e164', phone_e164),
      phone_display = coalesce(v ->> 'phone_display', phone_display),
      map_url = coalesce(v ->> 'map_url', map_url),
      address = case when v ? 'address' then v ->> 'address' else address end,
      business_platform_id = case when v ? 'business_platform_id' then v ->> 'business_platform_id' else business_platform_id end,
      municipal_license = case when v ? 'municipal_license' then v ->> 'municipal_license' else municipal_license end
    where id = 1;
  elsif new.key = 'hours' and jsonb_typeof(v) = 'object' then
    update public.site set
      closed_weekdays = coalesce(
        (select array_agg(x::smallint order by o) from jsonb_array_elements_text(v -> 'closed_weekdays') with ordinality as e(x, o)),
        '{}'
      ),
      opening_periods = coalesce(v -> 'periods', opening_periods)
    where id = 1;
  elsif new.key = 'reply_window_hours' and jsonb_typeof(v) = 'number' then
    update public.site set reply_within_hours = (v #>> '{}')::numeric::smallint where id = 1;
  end if;
  return null;
end
$$;
create trigger settings_sync_site after insert or update on public.settings
  for each row execute function public.sync_site_from_settings();
