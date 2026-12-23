-- لوحة التحكم: العملاء والمستخدمون والمراقبة (docs/brief-v3.0.md §5.7 و§5.9).
-- دوال security definer تتحقق من الجلسة والصلاحية بنفسها:
--   - admin_customers_search / admin_customer_file: بحث العملاء وملف العميل للقائد والمشرف. الجوال مخفي جزئياً
--     داخل القاعدة نفسها ما لم تكن للجلسة view_full_phone، فلا يخرج الرقم الكامل إلى الخادم أصلاً.
--   - admin_staff_create / admin_staff_save_permissions / admin_staff_set_active / admin_staff_set_mfa_required /
--     admin_staff_after_password_reset: إدارة المشرفين للقائد وحده (users)، والقابل للمنح فقط يُكتب.
--   - admin_staff_performance: أداء المشرفين (من request_events بفاعلها) للقائد وحده.
-- كتابات الموظفين تمر على مشغّلات التدقيق القائمة (staff_audit وstaff_permissions_audit) فتُسجَّل بالقيمة قبل
-- وبعد في activity_log، وكلمات المرور لا تدخل أي جدول هنا.

-- ===================================================================================
-- مساعدات
-- ===================================================================================

-- الجوال كما يراه من في الجلسة: كاملاً بصلاحية view_full_phone، وإلا مخفياً
create or replace function public._phone_for_staff(p_phone text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when public.has_permission('view_full_phone') then p_phone else public.mask_phone(p_phone) end
$$;

-- القائد أو المشرف النشط (المندوب لا يرى العملاء)
create or replace function public._is_leader_or_supervisor() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_staff()
    and exists (select 1 from public.staff s where s.id = auth.uid() and s.role in ('leader', 'supervisor'))
$$;

-- ===================================================================================
-- العملاء
-- ===================================================================================

create or replace function public.admin_customers_search(
  p_query text default null,
  p_blocked boolean default null,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_digits text;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
  v_rows jsonb;
begin
  if not public._is_leader_or_supervisor() then
    raise exception 'forbidden' using errcode = '42501', detail = 'customers';
  end if;
  if v_q is not null then
    -- أرقام عربية وفارسية ← لاتينية
    v_q := translate(v_q, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
    v_digits := regexp_replace(v_q, '\D', '', 'g');
  end if;

  with matched as (
    select c.*
    from public.customers c
    where (p_blocked is null or c.blocked = p_blocked)
      and (
        v_q is null
        or c.name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%'
        or (length(v_digits) >= 3 and regexp_replace(c.phone, '\D', '', 'g') like '%' || v_digits || '%')
        or exists (
          select 1 from public.requests r
          where r.customer_id = c.id
            and (r.code ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%'
                 or (length(v_digits) >= 1 and r.code like '%' || lpad(v_digits, 5, '0'))
                 or (length(v_digits) >= 3 and regexp_replace(r.customer_phone, '\D', '', 'g') like '%' || v_digits || '%'))
        )
      )
  ), page as (
    select * from matched order by created_at desc, id limit v_limit offset v_offset
  )
  select (select count(*) from matched),
         coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id,
           'name', p.name,
           'phone', public._phone_for_staff(p.phone),
           'blocked', p.blocked,
           'created_at', p.created_at,
           'orders_count', (select count(*) from public.requests r where r.customer_id = p.id),
           'open_orders', (select count(*) from public.requests r where r.customer_id = p.id and r.stage not in ('delivered', 'cancelled')),
           'last_order_at', (select max(r.created_at) from public.requests r where r.customer_id = p.id)
         ) order by p.created_at desc, p.id), '[]'::jsonb)
    into v_total, v_rows
  from page p;

  return jsonb_build_object('total', v_total, 'rows', v_rows, 'phone_full', public.has_permission('view_full_phone'));
end
$$;

create or replace function public.admin_customer_file(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  c public.customers;
  v_full boolean := public.has_permission('view_full_phone');
begin
  if not public._is_leader_or_supervisor() then
    raise exception 'forbidden' using errcode = '42501', detail = 'customers';
  end if;
  select * into c from public.customers where id = p_customer;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'customer';
  end if;

  return jsonb_build_object(
    'phone_full', v_full,
    'customer', jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'phone', public._phone_for_staff(c.phone),
      'blocked', c.blocked,
      'blocked_reason', c.blocked_reason,
      'marketing_consent', c.marketing_consent,
      'order_messages_consent_at', c.order_messages_consent_at,
      'created_at', c.created_at
    ),
    'vehicles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'label', v.label, 'nickname', v.nickname, 'year', v.year,
        'vin', v.vin, 'plate', v.plate, 'created_at', v.created_at) order by v.created_at desc)
      from public.customer_vehicles v where v.customer_id = c.id
    ), '[]'::jsonb),
    'addresses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'recipient_name', a.recipient_name,
        'recipient_phone', public._phone_for_staff(a.recipient_phone),
        'city_id', a.city_id, 'city_name', ci.name_ar, 'district', a.district, 'street', a.street,
        'short_address', a.short_address, 'building_number', a.building_number,
        'additional_number', a.additional_number, 'postal_code', a.postal_code) order by a.created_at desc)
      from public.addresses a left join public.cities ci on ci.id = a.city_id
      where a.customer_id = c.id
    ), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'code', r.code, 'kind', r.kind, 'stage', r.stage, 'payment_status', r.payment_status,
        'service_label', r.service_label, 'vehicle_label', r.vehicle_label,
        'total', coalesce(r.total, r.amount), 'created_at', r.created_at, 'delivered_at', r.delivered_at,
        'cancelled_at', r.cancelled_at) order by r.created_at desc)
      from (select * from public.requests where customer_id = c.id order by created_at desc limit 200) r
    ), '[]'::jsonb),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'number', i.number, 'kind', i.kind, 'type', i.type, 'is_trial', i.is_trial,
        'total', i.total, 'issued_at', i.issued_at, 'request_code', r.code) order by i.issued_at desc)
      from public.invoices i join public.requests r on r.id = i.request_id
      where r.customer_id = c.id
    ), '[]'::jsonb),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'number', d.number, 'token', d.token, 'status', d.status, 'sample', d.sample,
        'issued_at', d.issued_at, 'request_code', r.code) order by d.issued_at desc)
      from public.maintenance_documents d join public.requests r on r.id = d.request_id
      where r.customer_id = c.id
    ), '[]'::jsonb),
    'reviews', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', rv.id, 'request_code', r.code, 'part_rating', rv.part_rating, 'packing_rating', rv.packing_rating,
        'delivery_rating', rv.delivery_rating, 'matched', rv.matched, 'comment', rv.comment,
        'status', rv.status, 'used_at', rv.used_at) order by rv.created_at desc)
      from public.reviews rv join public.requests r on r.id = rv.request_id
      where r.customer_id = c.id and rv.used_at is not null
    ), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'body', n.body, 'author', n.author, 'author_name', s.display_name, 'created_at', n.created_at)
        order by n.created_at desc)
      from public.customer_notes n left join public.staff s on s.id = n.author
      where n.customer_id = c.id
    ), '[]'::jsonb)
  );
end
$$;

-- ===================================================================================
-- المستخدمون (للقائد وحده، صلاحية users)
-- ===================================================================================

-- يتحقق أن المستدعي قائد، وأن الهدف موظف موجود
create or replace function public._people_require_leader() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_permission('users') then
    raise exception 'forbidden' using errcode = '42501', detail = 'users';
  end if;
end
$$;

-- صف staff وصلاحياته معاً: حساب الدخول (auth.users) أنشأه الخادم قبلها بالمعرّف نفسه.
-- القائد لا يُنشأ من هنا (دوره الوحيد في الإعداد الأول)، والمندوب بلا صلاحيات ممنوحة
create or replace function public.admin_staff_create(
  p_id uuid,
  p_username text,
  p_display_name text,
  p_role text,
  p_mfa_required boolean,
  p_permissions text[]
) returns public.staff
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.staff;
  v_keys text[];
begin
  perform public._people_require_leader();
  if p_role is null or p_role not in ('supervisor', 'agent') then
    raise exception 'invalid_role' using errcode = '22023', detail = coalesce(p_role, '');
  end if;
  if exists (select 1 from public.staff s where lower(s.username) = lower(coalesce(p_username, ''))) then
    raise exception 'duplicate_username' using errcode = '23505';
  end if;
  insert into public.staff (id, username, display_name, role, active, must_change_password, mfa_required)
  values (p_id, lower(btrim(p_username)), btrim(p_display_name), p_role, true, true, coalesce(p_mfa_required, false))
  returning * into v;
  if p_role = 'supervisor' then
    select coalesce(array_agg(pm.key order by pm.sort), '{}') into v_keys
    from public.permissions pm where pm.grantable and pm.key = any (coalesce(p_permissions, '{}'));
    insert into public.staff_permissions (staff_id, permission_key, granted_by)
    select p_id, k, auth.uid() from unnest(v_keys) as k;
  end if;
  return v;
end
$$;

-- يستبدل صلاحيات مشرف بالقابلة للمنح من القائمة (ما سواها يُهمل)، ويرجع المحفوظ
create or replace function public.admin_staff_save_permissions(p_staff uuid, p_permissions text[]) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.staff;
  v_keys text[];
begin
  perform public._people_require_leader();
  select * into s from public.staff where id = p_staff for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'staff';
  end if;
  if s.role <> 'supervisor' then
    raise exception 'not_supervisor' using errcode = '22023';
  end if;
  select coalesce(array_agg(pm.key order by pm.sort), '{}') into v_keys
  from public.permissions pm where pm.grantable and pm.key = any (coalesce(p_permissions, '{}'));
  delete from public.staff_permissions sp where sp.staff_id = p_staff and sp.permission_key <> all (v_keys);
  insert into public.staff_permissions (staff_id, permission_key, granted_by)
  select p_staff, k, auth.uid() from unnest(v_keys) as k
  on conflict (staff_id, permission_key) do nothing;
  return v_keys;
end
$$;

-- تعطيل الحساب أو تفعيله. التعطيل يُخرجه من كل الأجهزة، والقائد الأخير لا يُعطَّل (مشغّل staff_keep_leader)
create or replace function public.admin_staff_set_active(p_staff uuid, p_active boolean) returns public.staff
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.staff;
begin
  perform public._people_require_leader();
  if p_staff = auth.uid() and not coalesce(p_active, false) then
    raise exception 'cannot_disable_self' using errcode = '22023';
  end if;
  update public.staff
     set active = coalesce(p_active, active),
         sessions_revoked_at = case when p_active is false then now() else sessions_revoked_at end
   where id = p_staff
   returning * into v;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'staff';
  end if;
  if p_active is false then
    begin
      delete from auth.sessions where user_id = p_staff;
    exception when insufficient_privilege or undefined_table then
      null;
    end;
  end if;
  return v;
end
$$;

-- فرض تطبيق التحقق على الحساب أو رفعه (القائد دائماً مفروض عليه)
create or replace function public.admin_staff_set_mfa_required(p_staff uuid, p_required boolean) returns public.staff
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.staff;
begin
  perform public._people_require_leader();
  select * into v from public.staff where id = p_staff for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'staff';
  end if;
  if v.role = 'leader' and not coalesce(p_required, false) then
    raise exception 'leader_mfa_required' using errcode = '22023';
  end if;
  update public.staff set mfa_required = coalesce(p_required, false) where id = p_staff returning * into v;
  return v;
end
$$;

-- بعد تعيين كلمة مرور مؤقتة جديدة: يطلب تغييرها في دخوله التالي ويخرج من كل الأجهزة
create or replace function public.admin_staff_after_password_reset(p_staff uuid) returns public.staff
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.staff;
begin
  perform public._people_require_leader();
  update public.staff
     set must_change_password = true, sessions_revoked_at = now(), failed_attempts = 0, locked_until = null
   where id = p_staff
   returning * into v;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'staff';
  end if;
  begin
    delete from auth.sessions where user_id = p_staff;
  exception when insufficient_privilege or undefined_table then
    null;
  end;
  return v;
end
$$;

-- ===================================================================================
-- أداء المشرفين (من request_events بفاعلها) — للقائد وحده
-- ===================================================================================

-- لكل موظف: الطلبات التي عالجها، وعمليات الاعتماد (الإرسال والاعتماد لحساب مهلة الرد في TypeScript بقاعدة الدوام)،
-- والإلغاءات، وطلبات الخصم وقراراتها
create or replace function public.admin_staff_performance(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_from timestamptz := coalesce(p_from, now() - interval '30 days');
  v_to timestamptz := coalesce(p_to, now());
begin
  perform public._people_require_leader();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'staff_id', s.id,
      'display_name', s.display_name,
      'username', s.username,
      'role', s.role,
      'active', s.active,
      'handled', (
        select count(distinct e.request_id) from public.request_events e
        where e.actor_id = s.id and e.actor_type = 'staff' and e.at >= v_from and e.at < v_to),
      'cancelled', (
        select count(*) from public.request_events e
        where e.actor_id = s.id and e.actor_type = 'staff' and e.type = 'stage' and e.to_stage = 'cancelled'
          and e.at >= v_from and e.at < v_to),
      'discount_requested', (
        select count(*) from public.discount_requests d where d.requested_by = s.id and d.at >= v_from and d.at < v_to),
      'discount_decided', (
        select count(*) from public.discount_requests d where d.decided_by = s.id and d.decided_at >= v_from and d.decided_at < v_to),
      'approvals', coalesce((
        select jsonb_agg(jsonb_build_object(
          'request_id', r.id, 'submitted_at', r.submitted_at, 'paused_ms', r.paused_ms, 'approved_at', e.at)
          order by e.at)
        from public.request_events e join public.requests r on r.id = e.request_id
        where e.actor_id = s.id and e.actor_type = 'staff' and e.type = 'stage'
          and e.to_stage = 'confirmed' and e.from_stage in ('requested', 'awaiting_data')
          and e.at >= v_from and e.at < v_to
      ), '[]'::jsonb)
    ) order by s.role, s.display_name)
    from public.staff s
    where s.role in ('leader', 'supervisor')
  ), '[]'::jsonb);
end
$$;

-- ===================================================================================
-- صلاحيات التنفيذ (نمط 20261216100800_rls.sql): لا شيء للزائر، والدالة تفحص صلاحيتها بنفسها
-- ===================================================================================

-- المساعدات تُنفَّذ من داخل دوال security definer فقط (بصلاحية مالكها)، فلا تُمنح للجلسة
revoke execute on function
  public._phone_for_staff(text),
  public._is_leader_or_supervisor(),
  public._people_require_leader(),
  public.admin_customers_search(text, boolean, integer, integer),
  public.admin_customer_file(uuid),
  public.admin_staff_create(uuid, text, text, text, boolean, text[]),
  public.admin_staff_save_permissions(uuid, text[]),
  public.admin_staff_set_active(uuid, boolean),
  public.admin_staff_set_mfa_required(uuid, boolean),
  public.admin_staff_after_password_reset(uuid),
  public.admin_staff_performance(timestamptz, timestamptz)
from public, anon, authenticated;

grant execute on function
  public._phone_for_staff(text),
  public._is_leader_or_supervisor(),
  public._people_require_leader()
to service_role;

grant execute on function
  public.admin_customers_search(text, boolean, integer, integer),
  public.admin_customer_file(uuid),
  public.admin_staff_create(uuid, text, text, text, boolean, text[]),
  public.admin_staff_save_permissions(uuid, text[]),
  public.admin_staff_set_active(uuid, boolean),
  public.admin_staff_set_mfa_required(uuid, boolean),
  public.admin_staff_after_password_reset(uuid),
  public.admin_staff_performance(timestamptz, timestamptz)
to authenticated, service_role;
