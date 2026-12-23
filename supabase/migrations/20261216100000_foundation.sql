-- الأساس والإدارة (docs/brief-v3.0.md §3 و§5.9): الموظفون والصلاحيات والإعدادات وسجل النشاط
-- ومرات الدخول والعروض المحفوظة ومكتبة الصور وحد المحاولات والعدّادات، ودوال الصلاحية.
--
-- قواعد عامة لكل الترحيلات:
--   - المبالغ بالهللة أعداداً صحيحة، والأوقات timestamptz، والتوقيت Asia/Riyadh (UTC+3 بلا توقيت صيفي).
--   - الدوال الحساسة security definer مع search_path ثابت، وتتحقق بنفسها من auth.uid() والصلاحية.
--   - الدوال الداخلية تُسحب منها صلاحية التنفيذ من anon وauthenticated في ترحيل RLS.
--   - أخطاء الدوال رسائل ثابتة بالإنجليزية (forbidden، stage_mismatch ...) تترجمها الواجهة.
--   - التعبئة الأولى (seed.sql) تضبط td.seeding = on فلا تُسجَّل نسخاً ولا نشاطاً.

-- ===================================================================================
-- دوال مساعدة عامة
-- ===================================================================================

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- مستوى التحقق في الجلسة: aal1 بكلمة المرور، وaal2 بعد تطبيق التحقق
create or replace function public.jwt_aal() returns text
language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1')
$$;

-- وقت إصدار الجلسة (iat) — لإخراج الموظف من كل الأجهزة
-- وقت الدخول الأصلي للجلسة: أقدم طابع في amr (يبقى كما هو مع تجديد الرمز)، وإلا iat. فالرمز المجدَّد
-- لجلسة قديمة لا يتجاوز «أخرجه من كل الأجهزة» (sessions_revoked_at) حتى لو بقيت جلستها.
create or replace function public.jwt_issued_at() returns timestamptz
language sql stable as $$
  select coalesce(
    (select to_timestamp(min((a ->> 'timestamp')::double precision))
       from jsonb_array_elements(
         case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
       ) as a
      where (a ->> 'timestamp') ~ '^[0-9]+(\.[0-9]+)?$'),
    case
      when (auth.jwt() ->> 'iat') ~ '^[0-9]+(\.[0-9]+)?$' then to_timestamp((auth.jwt() ->> 'iat')::double precision)
    end
  )
$$;

-- التاريخ والوقت بتوقيت الرياض
create or replace function public.riyadh_date(p_at timestamptz default now()) returns date
language sql stable as $$
  select (p_at at time zone 'Asia/Riyadh')::date
$$;

-- رمز عشوائي طويل لروابط الفاتورة والوثيقة والتقييم: 32 بايتاً من gen_random_uuid بترميز base64url
create or replace function public.random_token() returns text
language sql volatile as $$
  select translate(rtrim(encode(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()), 'base64'), '='), '+/', '-_')
$$;

-- الجوال مموّهاً: آخر 3 أرقام فقط «•••••••567» (نفس maskPhone في src/lib/certificate-schema.ts)
create or replace function public.mask_phone(p_phone text) returns text
language sql immutable as $$
  with d as (select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as digits)
  select case
    when p_phone is null then null
    when length(digits) < 4 then repeat('•', length(digits))
    else repeat('•', length(digits) - 3) || right(digits, 3)
  end
  from d
$$;

-- المستخدم النهائي (زائر أو جلسة) لا مالك القاعدة ولا المفتاح السري ولا دالة security definer
create or replace function public.is_end_user() returns boolean
language sql stable as $$
  select current_user in ('anon', 'authenticated')
$$;

-- ===================================================================================
-- الموظفون والصلاحيات
-- ===================================================================================

create table public.staff (
  id uuid primary key references auth.users (id) on delete cascade,
  -- يقابله بريد اصطناعي <username>@staff.trustdrive.invalid
  username text not null unique check (username ~ '^[a-z0-9._-]{3,32}$'),
  display_name text not null check (length(btrim(display_name)) between 1 and 60),
  role text not null check (role in ('leader', 'supervisor', 'agent')),
  active boolean not null default true,
  must_change_password boolean not null default true,
  mfa_required boolean not null default false,
  sessions_revoked_at timestamptz,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- تطبيق التحقق إلزامي للقائد دائماً
  constraint staff_leader_mfa check (role <> 'leader' or mfa_required)
);
create trigger staff_updated_at before update on public.staff
  for each row execute function public.set_updated_at();

create table public.permissions (
  key text primary key check (key ~ '^[a-z_]+$'),
  label text not null,
  -- غير القابلة للمنح للقائد وحده دائماً: prices وcosts وfees وusers وsettings
  grantable boolean not null,
  sort smallint not null default 0
);

create table public.staff_permissions (
  staff_id uuid not null references public.staff (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  granted_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (staff_id, permission_key)
);

-- لا يُمنح إلا القابل للمنح، ولا يُمنح إلا لمشرف
create or replace function public.staff_permissions_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.permissions p where p.key = new.permission_key and p.grantable) then
    raise exception 'permission_not_grantable' using errcode = 'check_violation', detail = new.permission_key;
  end if;
  if not exists (select 1 from public.staff s where s.id = new.staff_id and s.role = 'supervisor') then
    raise exception 'grantee_not_supervisor' using errcode = 'check_violation';
  end if;
  if new.granted_by is null then
    new.granted_by := auth.uid();
  end if;
  return new;
end
$$;
create trigger staff_permissions_guard before insert or update on public.staff_permissions
  for each row execute function public.staff_permissions_guard();

-- موظف نشط، جلسته بعد آخر «أخرجه من كل الأجهزة»، وبتطبيق التحقق إن فُرض عليه
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from public.staff s
    where s.id = auth.uid()
      and s.active
      and (s.sessions_revoked_at is null or public.jwt_issued_at() > s.sessions_revoked_at)
      and (not s.mfa_required or public.jwt_aal() = 'aal2')
  )
$$;

-- القائد: موظف نشط بدور leader وبمستوى aal2 في الجلسة نفسها
create or replace function public.is_leader() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_staff()
    and public.jwt_aal() = 'aal2'
    and exists (select 1 from public.staff s where s.id = auth.uid() and s.role = 'leader')
$$;

-- القائد كل الصلاحيات، والمشرف ما مُنح له من القابلة للمنح فقط
create or replace function public.has_permission(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_leader()
    or (
      public.is_staff()
      and exists (
        select 1
        from public.staff_permissions sp
        join public.permissions pm on pm.key = sp.permission_key and pm.grantable
        join public.staff s on s.id = sp.staff_id and s.role = 'supervisor'
        where sp.staff_id = auth.uid() and sp.permission_key = p
      )
    )
$$;

-- القائد النشط الأخير لا يُعطَّل ولا يتغير دوره
create or replace function public.staff_keep_leader() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.role = 'leader' and old.active and (new.role <> 'leader' or not new.active) then
    if not exists (select 1 from public.staff s where s.role = 'leader' and s.active and s.id <> old.id) then
      raise exception 'last_leader' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end
$$;
create trigger staff_keep_leader before update on public.staff
  for each row execute function public.staff_keep_leader();

-- ===================================================================================
-- الإعدادات (§5.11) — القائد يكتب، والعامة منها تُقرأ للكل
-- ===================================================================================

create table public.settings (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  value jsonb not null,
  -- يقرؤه الموقع بلا دخول (قائمة public_settings)
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id) on delete set null
);
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- قراءة إعداد داخل الدوال (داخلية: تُسحب من anon وauthenticated)
create or replace function public.setting(p_key text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select s.value from public.settings s where s.key = p_key
$$;

create or replace function public.setting_bool(p_key text, p_default boolean default false) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select case when jsonb_typeof(s.value) = 'boolean' then (s.value #>> '{}')::boolean end
     from public.settings s where s.key = p_key),
    p_default
  )
$$;

create or replace function public.setting_num(p_key text, p_default numeric default null) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::numeric end
     from public.settings s where s.key = p_key),
    p_default
  )
$$;

-- إعداد عام بمفتاحه للزائر — null لغير العام
create or replace function public.public_setting(p_key text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select s.value from public.settings s where s.key = p_key and s.is_public
$$;

-- إظهار الأسعار للعميل (القرار 6): يُقرأ في سياسة جدول الأسعار
create or replace function public.show_prices() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.setting_bool('show_prices', true)
$$;

-- ===================================================================================
-- سجل النشاط ومرات الدخول والعروض المحفوظة والصور
-- ===================================================================================

create table public.activity_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_type text not null check (actor_type in ('staff', 'customer', 'system')),
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  ip text,
  at timestamptz not null default now()
);
create index activity_log_at on public.activity_log (at desc);
create index activity_log_actor on public.activity_log (actor_id, at desc);
create index activity_log_entity on public.activity_log (entity, entity_id);

-- يُكتب من الدوال والمحفّزات فقط (داخلية)
create or replace function public.log_activity(
  p_action text,
  p_entity text,
  p_entity_id text default null,
  p_before jsonb default null,
  p_after jsonb default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if current_setting('td.seeding', true) = 'on' then
    return;
  end if;
  insert into public.activity_log (actor_id, actor_type, action, entity, entity_id, before, after)
  values (
    v_uid,
    case
      when v_uid is null then 'system'
      when exists (select 1 from public.staff s where s.id = v_uid) then 'staff'
      else 'customer'
    end,
    p_action, p_entity, p_entity_id, p_before, p_after
  );
end
$$;

-- محفّز تدقيق عام: كل كتابة بالقيمة قبل وبعد. وسائطه أسماء أعمدة المفتاح (الافتراضي id)
create or replace function public.audit_row() returns trigger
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
  if tg_nargs = 0 then
    v_key := v_row ->> 'id';
  else
    select string_agg(v_row ->> tg_argv[k], ':' order by k) into v_key
    from generate_series(0, tg_nargs - 1) as k;
  end if;
  perform public.log_activity(tg_table_name || '.' || lower(tg_op), tg_table_name, v_key, v_before, v_after);
  return null;
end
$$;

create trigger staff_audit after insert or update or delete on public.staff
  for each row execute function public.audit_row();
create trigger staff_permissions_audit after insert or update or delete on public.staff_permissions
  for each row execute function public.audit_row('staff_id', 'permission_key');
create trigger settings_audit after insert or update or delete on public.settings
  for each row execute function public.audit_row('key');

create table public.staff_logins (
  id bigint generated always as identity primary key,
  staff_id uuid references public.staff (id) on delete cascade,
  username text,
  at timestamptz not null default now(),
  user_agent text,
  ip text,
  success boolean not null
);
create index staff_logins_staff on public.staff_logins (staff_id, at desc);

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  screen text not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  filters jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (staff_id, screen, name)
);

-- مكتبة الصور والملفات: الحاويات خاصة بروابط موقّعة، والنص البديل إلزامي
create table public.media (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  path text not null,
  alt text not null check (length(btrim(alt)) >= 1),
  width integer check (width > 0),
  height integer check (height > 0),
  bytes integer check (bytes >= 0),
  kind text not null default 'other' check (kind in (
    'catalog', 'vehicle', 'key_set', 'document_photo', 'istimara', 'review', 'return', 'damage',
    'package', 'supplier_invoice', 'receipt', 'other'
  )),
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (bucket, path)
);

-- ===================================================================================
-- حد المحاولات والعدّادات
-- ===================================================================================

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);

-- يسجّل محاولة ويعيد true إذا كانت ضمن الحد (مسموحة)، وfalse إذا تجاوزته. نوافذ ثابتة (داخلية)
create or replace function public.hit_rate_limit(p_key text, p_window_seconds integer, p_max integer) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into v_count;
  -- تنظيف نوافذ المفتاح نفسه القديمة، وأحياناً كل نافذة مضى عليها يوم
  delete from public.rate_limits where key = p_key and window_start < v_window - make_interval(secs => p_window_seconds);
  if random() < 0.01 then
    delete from public.rate_limits where window_start < clock_timestamp() - interval '1 day';
  end if;
  return v_count <= p_max;
end
$$;

-- النماذج العامة وطلب كود الدخول (§4.7): نطاقات ثابتة بحدود ثابتة، للزائر والعميل
create or replace function public.check_rate_limit(p_scope text, p_subject text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_window integer;
  v_max integer;
begin
  case p_scope
    when 'otp_phone' then v_window := 3600; v_max := 5;
    when 'otp_ip' then v_window := 3600; v_max := 20;
    when 'public_form' then v_window := 600; v_max := 10;
    when 'staff_login' then v_window := 900; v_max := 10;
    else raise exception 'unknown_rate_scope' using errcode = 'invalid_parameter_value';
  end case;
  if p_subject is null or length(p_subject) = 0 or length(p_subject) > 200 then
    raise exception 'invalid_subject' using errcode = 'invalid_parameter_value';
  end if;
  return public.hit_rate_limit(p_scope || ':' || p_subject, v_window, v_max);
end
$$;

-- عدّادات بلا فجوات: الصف يُقفل حتى نهاية المعاملة، والإلغاء يرجع الرقم (لا SEQUENCE)
create table public.invoice_counters (
  scope text primary key check (scope ~ '^[a-z_]+$'),
  last_value bigint not null default 0 check (last_value >= 0)
);

create or replace function public.next_counter(p_scope text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v bigint;
begin
  update public.invoice_counters set last_value = last_value + 1 where scope = p_scope returning last_value into v;
  if v is null then
    insert into public.invoice_counters as c (scope, last_value) values (p_scope, 1)
    on conflict (scope) do update set last_value = c.last_value + 1
    returning c.last_value into v;
  end if;
  return v;
end
$$;
