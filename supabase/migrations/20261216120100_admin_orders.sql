-- لوحة التحكم: معالجة الطلبات (docs/brief-v3.0.md §5.3 و§6، والملحق ب 5.3 و7.1 و9.3 و10.3 و11 و16.3).
-- دوال فوق ما في 20261216100600_functions_orders.sql، كلها security definer بمسار بحث ثابت وتتحقق من
-- الجلسة والصلاحية بنفسها، وأسماؤها تبدأ بـ order_ فلا تتقاطع مع أقسام اللوحة الأخرى:
--   - order_approve: «اعتمد» للوحة — يرفض الطلب بلا بنود، وما يُعمل في المركز يُعتمد بموعد صالح وسعته،
--     ثم approve_request نفسها (المبلغ من البنود والرسوم، والمصدر الواحد، وحجز مخزون حائل).
--   - order_item_unavailable وorder_item_restore: «لم تتوفر» لكل بند قبل الاعتماد وتراجعها — البند يخرج
--     من المجموع ويُسجَّل في الطلب المفقود، ورسم الشحن يُعاد حسابه للبنود الباقية.
--   - order_request_data: «بانتظار بيانات منك» بالحقول الناقصة (رقم الهيكل أو العنوان) فيتوقف العدّاد.
--   - order_reschedule وorder_slot_load: التأجيل بفحص الموعد والسعة، وحِمل مواعيد اليوم.
--   - order_set_tow_band وorder_set_tow_driver: شريحة مسافة السطحة من جدول القائد، وبيانات السائق.
--   - order_margin_low: تنبيه الهامش للمشرف — علم واحد بلا تكلفة ولا هامش ولا الحد (القرار 13).
-- ومعها قوالب الرسائل الناقصة (الملحق ب 11)، وسياسة رفع صور قبل وبعد لوثيقة الصيانة.

-- ===================================================================================
-- مساعدات داخلية
-- ===================================================================================

-- يضع خانة في تفاصيل الطلب (requests.details: [{label, value}]) أو يحذفها إن كانت القيمة فارغة
create or replace function public._order_detail_set(p_details jsonb, p_label text, p_value text) returns jsonb
language sql immutable as $$
  select coalesce((
      select jsonb_agg(d.value order by d.ordinality)
      from jsonb_array_elements(case when jsonb_typeof(p_details) = 'array' then p_details else '[]'::jsonb end)
        with ordinality as d
      where d.value ->> 'label' is distinct from p_label
    ), '[]'::jsonb)
    || case
      when nullif(btrim(coalesce(p_value, '')), '') is null then '[]'::jsonb
      else jsonb_build_array(jsonb_build_object('label', p_label, 'value', btrim(p_value)))
    end
$$;

-- موعد في المركز: من مواعيد الحجز، في يوم دوام غير ماضٍ، وسعة مجموعة الخدمة للحجز (كما في submit_order)
-- والطلب نفسه لا يُعد. الموظف يحجز لليوم نفسه (min_lead_days للعميل وحده).
create or replace function public._order_slot_check(p_request uuid, p_date date, p_time text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_rules public.booking_rules;
  v_spec text;
  v_cap integer;
begin
  select * into r from public.requests where id = p_request;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  if p_date is null or p_time is null then
    raise exception 'slot_required' using errcode = '22023';
  end if;
  if p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or not exists (select 1 from public.booking_periods bp where p_time = any (bp.slots)) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;
  select * into v_rules from public.booking_rules where id = 1;
  if extract(dow from p_date)::smallint = any (coalesce(v_rules.closed_weekdays, '{5}'))
     or p_date < public.riyadh_date()
     or p_date > public.riyadh_date() + make_interval(months => 12)
     or exists (
       select 1 from jsonb_array_elements(coalesce(public.setting('holidays'), '[]')) as h
       where to_char(p_date, 'YYYY-MM-DD') between h ->> 'date' and coalesce(nullif(h ->> 'to', ''), h ->> 'date')
     ) then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;
  if r.kind = 'booking' then
    for v_spec in
      select distinct s.specialty
      from public.request_services rs
      join public.services s on s.slug = rs.service_slug
      where rs.request_id = r.id
    loop
      v_cap := (public.setting('slot_capacity') ->> v_spec)::integer;
      if v_cap is not null and (
        select count(distinct o.id)
        from public.requests o
        join public.request_services os on os.request_id = o.id
        join public.services s on s.slug = os.service_slug
        where o.kind = 'booking' and o.stage <> 'cancelled' and o.id <> r.id
          and coalesce(o.approved_date, o.slot_date) = p_date
          and coalesce(o.approved_time, o.slot_time) = p_time
          and s.specialty = v_spec
      ) >= v_cap then
        raise exception 'slot_full' using errcode = '22023', detail = v_spec;
      end if;
    end loop;
  end if;
end
$$;

-- رسم الشحن للبنود الباقية بعد تغيّر البنود (الملحق ب 16.2: الرسم يلتزم به المركز ما لم تتغير البنود أو
-- المدينة). «بعد التأكيد» يفتح طلب تسعير شحن للقائد، والممنوع أو الطلب بلا بنود يبقي الرسم كما هو.
create or replace function public._order_requote(p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_lines jsonb;
  v_missing boolean;
  v_subtotal integer;
  v_quote jsonb;
begin
  select * into r from public.requests where id = p_request;
  if r.fulfillment is distinct from 'ship' or r.city_id is null then
    return;
  end if;
  select
    coalesce(jsonb_agg(jsonb_build_object('item_type', i.item_type, 'item_ref', i.item_ref, 'quantity', i.quantity) order by i.sort), '[]'),
    coalesce(bool_or(i.unit_price is null), false),
    coalesce(sum(i.unit_price * i.quantity), 0)
    into v_lines, v_missing, v_subtotal
  from public.request_items i
  where i.request_id = p_request and i.status = 'active';
  if jsonb_array_length(v_lines) = 0 then
    return;
  end if;
  v_quote := public._shipping_quote(v_lines, r.city_id, case when v_missing then null else v_subtotal end, now());
  if v_quote ->> 'status' = 'ok' then
    update public.requests set
      shipping_fee = (v_quote ->> 'fee')::integer,
      fee_basis = coalesce(v_quote -> 'basis', '{}') || jsonb_build_object('status', 'ok', 'reason', v_quote -> 'reason')
    where id = p_request;
    update public.price_requests set status = 'cancelled'
    where request_id = p_request and item_type = 'shipping' and status = 'open';
  elsif v_quote ->> 'status' = 'needs_quote' then
    update public.requests set
      shipping_fee = null,
      fee_basis = coalesce(v_quote -> 'basis', '{}') || jsonb_build_object('status', 'needs_quote', 'reason', v_quote -> 'reason')
    where id = p_request;
    if not exists (
      select 1 from public.price_requests pr
      where pr.request_id = p_request and pr.item_type = 'shipping' and pr.status = 'open'
    ) then
      insert into public.price_requests (request_id, item_type, item_ref) values (p_request, 'shipping', r.city_id);
    end if;
  end if;
end
$$;

-- ===================================================================================
-- «اعتمد» للوحة: بنود وموعد، ثم approve_request
-- ===================================================================================

create or replace function public.order_approve(
  p_request uuid,
  p_payment_type text,
  p_origin_id text default null,
  p_approved_date date default null,
  p_approved_time text default null,
  p_reservations jsonb default '[]',
  p_expected text default 'requested'
) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_date date;
  v_time text;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.stage <> p_expected or r.stage <> 'requested' then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if not exists (select 1 from public.request_items i where i.request_id = r.id and i.status = 'active') then
    raise exception 'items_required' using errcode = '22023';
  end if;
  -- ما يُعمل في المركز (حجز، مفاتيح، تصفية، قطعة بطريقة fit) يُعتمد بموعده، وغيره بلا موعد
  if public._request_condition(r, 'onsite') then
    v_date := coalesce(p_approved_date, r.slot_date);
    v_time := coalesce(p_approved_time, r.slot_time);
    perform public._order_slot_check(r.id, v_date, v_time);
  end if;
  return public.approve_request(r.id, p_payment_type, p_origin_id, v_date, v_time, p_reservations, p_expected);
end
$$;

-- ===================================================================================
-- «لم تتوفر» لكل بند قبل الاعتماد (الملحق ب 7.1)، وتراجعها
-- ===================================================================================

create or replace function public.order_item_unavailable(p_item uuid, p_expected text default 'requested')
returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item public.request_items;
  r public.requests;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  select * into v_item from public.request_items where id = p_item;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request_item';
  end if;
  r := public._lock_request(v_item.request_id);
  if r.stage <> p_expected or r.stage not in ('requested', 'awaiting_data') then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  select * into v_item from public.request_items where id = p_item for update;
  if v_item.status <> 'active' then
    raise exception 'item_not_active' using detail = v_item.status;
  end if;

  update public.request_items set status = 'unavailable' where id = p_item;
  update public.price_requests set status = 'cancelled' where request_item_id = p_item and status = 'open';
  insert into public.demand_gap (part_name, reason, customer_id, vehicle, request_id, make, model)
  select v_item.label, 'unavailable', r.customer_id, v_item.vehicle, r.id, coalesce(v.brand_ar, ''), coalesce(v.model_ar, '')
  from (select 1) as one
  left join public.vehicles v on v.slug = coalesce(v_item.vehicle ->> 'vehicle_slug', r.vehicle_slug);

  perform public._order_requote(r.id);
  perform public._recalc_request(r.id);
  perform public._request_event(r.id, 'edit', null, null,
    jsonb_build_object('item_unavailable', p_item, 'label', v_item.label), 'staff');
  perform public.log_activity('request.item_unavailable', 'request_items', p_item::text,
    jsonb_build_object('status', 'active'), jsonb_build_object('status', 'unavailable', 'request_id', r.id));
  select * into r from public.requests where id = r.id;
  return r;
end
$$;

-- تراجع «لم تتوفر» قبل الاعتماد: البند يرجع للمجموع، والبند بلا سعر يرجع طلب تسعيره، وسطر الطلب المفقود يُحذف
create or replace function public.order_item_restore(p_item uuid, p_expected text default 'requested')
returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item public.request_items;
  r public.requests;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  select * into v_item from public.request_items where id = p_item;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request_item';
  end if;
  r := public._lock_request(v_item.request_id);
  if r.stage <> p_expected or r.stage not in ('requested', 'awaiting_data') then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  select * into v_item from public.request_items where id = p_item for update;
  if v_item.status <> 'unavailable' then
    raise exception 'item_not_active' using detail = v_item.status;
  end if;

  update public.request_items set status = 'active' where id = p_item;
  if v_item.unit_price is null and not exists (
    select 1 from public.price_requests pr where pr.request_item_id = p_item and pr.status = 'open'
  ) then
    insert into public.price_requests (request_id, request_item_id, item_type, item_ref, grade, generation_id)
    values (r.id, p_item, case when v_item.item_type = 'service' then 'labor' else v_item.item_type end,
      v_item.item_ref, v_item.grade, v_item.vehicle ->> 'generation_id');
  end if;
  delete from public.demand_gap g
  where g.id = (
    select d.id from public.demand_gap d
    where d.request_id = r.id and d.part_name = v_item.label and d.reason = 'unavailable'
    order by d.created_at desc limit 1
  );

  perform public._order_requote(r.id);
  perform public._recalc_request(r.id);
  perform public._request_event(r.id, 'edit', null, null,
    jsonb_build_object('item_restored', p_item, 'label', v_item.label), 'staff');
  perform public.log_activity('request.item_restore', 'request_items', p_item::text,
    jsonb_build_object('status', 'unavailable'), jsonb_build_object('status', 'active', 'request_id', r.id));
  select * into r from public.requests where id = r.id;
  return r;
end
$$;

-- ===================================================================================
-- «بانتظار بيانات منك» بما ينقص (الملحق أ 5.3 و7.1): العدّاد يتوقف حتى يكمل العميل
-- ===================================================================================

create or replace function public.order_request_data(p_request uuid, p_fields text[], p_expected text default 'requested')
returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  t public.stage_transitions;
  v_fields text[];
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.stage <> p_expected or r.stage <> 'requested' then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  t := public._transition_row(r.kind, 'requested', 'awaiting_data', 'approve');
  if t.id is null then
    raise exception 'no_rule' using detail = 'requested->awaiting_data';
  end if;
  perform public._require_conditions(r, t.requires);
  select array_agg(distinct f order by f) into v_fields from unnest(coalesce(p_fields, '{}')) as f;
  if v_fields is null or exists (select 1 from unnest(v_fields) as f where f not in ('vin', 'address')) then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'fields';
  end if;
  return public._enter_stage(r.id, 'awaiting_data', null, 'staff', jsonb_build_object('fields', to_jsonb(v_fields)));
end
$$;

-- ===================================================================================
-- الموعد: حِمل مواعيد اليوم، والتأجيل
-- ===================================================================================

-- لكل موعد في اليوم: عدد الطلبات القائمة، وكم منها في كل مجموعة خدمة (السعة من الإعداد slot_capacity)
create or replace function public.order_slot_load(p_date date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'time', x.slot, 'total', x.total, 'alignment', x.alignment, 'electrical', x.electrical
    ) order by x.slot)
    from (
      select
        coalesce(r.approved_time, r.slot_time) as slot,
        count(*)::integer as total,
        (count(*) filter (where exists (
          select 1 from public.request_services rs join public.services s on s.slug = rs.service_slug
          where rs.request_id = r.id and s.specialty = 'alignment'
        )))::integer as alignment,
        (count(*) filter (where exists (
          select 1 from public.request_services rs join public.services s on s.slug = rs.service_slug
          where rs.request_id = r.id and s.specialty = 'electrical'
        )))::integer as electrical
      from public.requests r
      where r.stage <> 'cancelled'
        and coalesce(r.approved_date, r.slot_date) = p_date
        and coalesce(r.approved_time, r.slot_time) is not null
      group by 1
    ) as x
  ), '[]'::jsonb);
end
$$;

-- التأجيل بعد الاعتماد لما يُعمل في المركز: موعد صالح وسعته، ويُسجَّل بالقديم والجديد والسبب
create or replace function public.order_reschedule(p_request uuid, p_date date, p_time text, p_reason text default null)
returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_new public.requests;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.stage not in ('confirmed', 'paid', 'prep', 'install', 'ready') then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if not public._request_condition(r, 'onsite') then
    raise exception 'condition_failed' using detail = 'onsite';
  end if;
  perform public._order_slot_check(r.id, p_date, p_time);
  if r.approved_date is not distinct from p_date and r.approved_time is not distinct from p_time then
    return r;
  end if;
  update public.requests set approved_date = p_date, approved_time = p_time where id = r.id returning * into v_new;
  perform public._request_event(r.id, 'edit', null, null, jsonb_build_object(
    'rescheduled', jsonb_build_object(
      'from_date', r.approved_date, 'from_time', r.approved_time, 'to_date', p_date, 'to_time', p_time),
    'reason', nullif(btrim(p_reason), '')), 'staff');
  perform public.log_activity('request.reschedule', 'requests', r.id::text,
    jsonb_build_object('approved_date', r.approved_date, 'approved_time', r.approved_time),
    jsonb_build_object('approved_date', p_date, 'approved_time', p_time, 'reason', nullif(btrim(p_reason), '')));
  return v_new;
end
$$;

-- ===================================================================================
-- السطحة: شريحة المسافة من جدول القائد، وبيانات السائق يدوياً (§5.3)
-- ===================================================================================

-- المشرف يحدد المسافة قبل الاعتماد: السعر من prices (tow) لشريحتها، وبلا سعر يبقى طلب تسعير للقائد
create or replace function public.order_set_tow_band(p_request uuid, p_band text) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_item public.request_items;
  v_band jsonb;
  v_price public.resolved_price;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.kind <> 'tow' then
    raise exception 'invalid_kind' using errcode = '22023', detail = r.kind;
  end if;
  if r.stage not in ('requested', 'awaiting_data') then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  select b.value into v_band
  from jsonb_array_elements(coalesce(public.setting('tow_bands'), '[]')) as b
  where b.value ->> 'key' = p_band;
  if v_band is null then
    raise exception 'unknown_item' using errcode = '22023', detail = coalesce(p_band, '');
  end if;
  select * into v_item from public.request_items
  where request_id = r.id and item_type = 'tow' and status = 'active'
  order by sort limit 1 for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request_item';
  end if;

  v_price := public.resolve_price('tow', p_band, null, null);
  update public.request_items set item_ref = p_band, unit_price = v_price.price, warranty_months = v_price.warranty_months
  where id = v_item.id;
  if v_price.price is not null then
    update public.price_requests set status = 'priced', priced_at = now(), priced_scope = 'general', item_ref = p_band
    where request_item_id = v_item.id and status = 'open';
  else
    update public.price_requests set item_ref = p_band where request_item_id = v_item.id and status = 'open';
    if not found then
      insert into public.price_requests (request_id, request_item_id, item_type, item_ref)
      values (r.id, v_item.id, 'tow', p_band);
    end if;
  end if;
  update public.requests set details = public._order_detail_set(details, 'المسافة', v_band ->> 'label') where id = r.id;
  perform public._recalc_request(r.id);
  perform public._request_event(r.id, 'edit', null, null,
    jsonb_build_object('tow_band', p_band, 'priced', v_price.price is not null), 'staff');
  perform public.log_activity('request.tow_band', 'requests', r.id::text,
    jsonb_build_object('item_ref', v_item.item_ref), jsonb_build_object('item_ref', p_band));
  select * into r from public.requests where id = r.id;
  return r;
end
$$;

-- بيانات سائق السطحة يدوياً: في تفاصيل الطلب فيراها العميل في «طلباتي»
create or replace function public.order_set_tow_driver(
  p_request uuid,
  p_name text,
  p_phone text,
  p_plate text default null
) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_plate text := nullif(btrim(coalesce(p_plate, '')), '');
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.kind <> 'tow' then
    raise exception 'invalid_kind' using errcode = '22023', detail = r.kind;
  end if;
  if r.stage in ('delivered', 'cancelled') then
    raise exception 'final' using detail = r.stage;
  end if;
  if v_name is null or length(v_name) > 60 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if v_phone is null or v_phone !~ '^05[0-9]{8}$' then
    raise exception 'phone_required' using errcode = '22023';
  end if;
  if v_plate is not null and length(v_plate) > 20 then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'plate';
  end if;
  update public.requests set details = public._order_detail_set(
      public._order_detail_set(public._order_detail_set(details, 'السائق', v_name), 'جوال السائق', v_phone),
      'لوحة السطحة', v_plate)
  where id = r.id
  returning * into r;
  perform public._request_event(r.id, 'edit', null, null, jsonb_build_object('tow_driver', true), 'staff');
  perform public.log_activity('request.tow_driver', 'requests', r.id::text, null,
    jsonb_build_object('name', v_name, 'plate', v_plate));
  return r;
end
$$;

-- ===================================================================================
-- تنبيه الهامش للمشرف (القرار 13): علم واحد فقط
-- ===================================================================================

-- هل في الطلب بند نشط هامشه أقل من حد القائد (margin_alert_percent)؟ التكلفة: سعر الشراء المسجّل للبند
-- إن وُجد، وإلا تكلفة صف السعر الذي يعطي سعره. نفس isMarginLow في src/lib/domain/pricing.ts. بلا حد لا تنبيه.
create or replace function public.order_margin_low(p_request uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_threshold numeric := public.setting_num('margin_alert_percent');
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_threshold is null then
    return false;
  end if;
  return exists (
    select 1
    from (
      select i.unit_price,
        coalesce(
          c.purchase_cost,
          case when i.item_ref is not null and i.item_type in ('part', 'labor', 'key_set', 'tasfiya', 'tow') then (
            select pc.cost from public.price_costs pc
            where pc.price_id = (public.resolve_price(i.item_type, i.item_ref, i.grade, i.vehicle ->> 'generation_id')).price_id
          ) end
        ) as cost
      from public.request_items i
      left join public.request_item_costs c on c.request_item_id = i.id
      where i.request_id = p_request and i.status = 'active' and i.unit_price is not null and i.unit_price > 0
    ) as x
    where x.cost is not null and ((x.unit_price - x.cost)::numeric / x.unit_price) * 100 < v_threshold
  );
end
$$;

-- ===================================================================================
-- قوالب الرسائل الناقصة (الملحق ب 11) — نصوص تشغيلية قصيرة بمتغيرات القوالب الحالية، يعدّلها المحتوى
-- ===================================================================================

select set_config('td.seeding', 'on', false);

insert into public.message_templates (key, name, body, sort) values
  ('awaiting_data', 'بانتظار بيانات منك', 'هلا {name}، معك مركز ترست درايف.
طلبك {service} ينقصه بيانات منك قبل ما نعتمده.
كمّلها من «طلباتي» في الموقع، وبعدها نكمل طلبك على طول.', 4),
  ('payment_expired', 'انتهت مهلة الدفع', 'هلا {name}، معك مركز ترست درايف.
انتهت مهلة الدفع لطلبك {service}.
إذا تبغى تكمل الطلب رد علينا هنا، ونتأكد لك من التوفر ونرسل رابطاً جديداً.', 5),
  ('item_unavailable', 'لم تتوفر', 'هلا {name}، معك مركز ترست درايف.
في طلبك {service} بند ما توفر وحذفناه من الطلب.
المبلغ بعد الحذف: {amount} ر.س.
تقدر تكمل بالباقي، أو تلغي الطلب من «طلباتي» في الموقع.', 6),
  ('at_pickup_point', 'في نقطة الاستلام', 'هلا {name}، معك مركز ترست درايف.
شحنة طلبك {service} وصلت نقطة الاستلام.
آخر يوم للاستلام: {date}.
صوّر الكرتون قبل ما تفتحه.
روابط الدفع ما تجيك إلا من رقمنا، وما نطلب منك أي مبلغ عند التسليم.', 7),
  ('at_freight_office', 'وصلت مكتب نقل المدن', 'هلا {name}، معك مركز ترست درايف.
شحنة طلبك {service} وصلت مكتب نقل المدن، واستلامها من المكتب.
صوّر الكرتون قبل ما تفتحه.
روابط الدفع ما تجيك إلا من رقمنا، وما نطلب منك أي مبلغ عند التسليم.', 8),
  ('return_decision', 'قرار الإرجاع', 'هلا {name}، معك مركز ترست درايف.
راجعنا طلب الإرجاع لطلبك {service}.
القرار وتفاصيله في «طلباتي» في الموقع، وإذا عندك سؤال رد علينا هنا.', 9)
on conflict (key) do nothing;

select set_config('td.seeding', '', false);

-- ===================================================================================
-- صور قبل وبعد لوثيقة الصيانة: يرفعها من يسلّم الطلب (صلاحية الاعتماد) في مجلده من حاوية catalog
-- (المسار <معرّف الموظف>/document_photo/<الملف> كما يكتبه src/lib/media/store.ts)
-- ===================================================================================

do $$
begin
  if to_regclass('storage.objects') is null then
    return;
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'td_catalog_document_photo'
  ) then
    return;
  end if;
  execute $p$create policy td_catalog_document_photo on storage.objects for insert to authenticated
    with check (
      bucket_id = 'catalog'
      and (storage.foldername(name))[1] = auth.uid()::text
      and (storage.foldername(name))[2] = 'document_photo'
      and public.has_permission('approve')
    )$p$;
exception when insufficient_privilege then
  -- تُضبط من لوحة Supabase (Storage ← Policies) إن لم تسمح الصلاحية
  raise warning 'storage policy td_catalog_document_photo skipped: %', sqlerrm;
end
$$;

-- ===================================================================================
-- صلاحيات التنفيذ (نمط 20261216100800_rls.sql): الداخلية مسحوبة، والواجهة لجلسة الموظف والدالة تفحص صلاحيتها
-- ===================================================================================

revoke execute on function
  public._order_detail_set(jsonb, text, text),
  public._order_slot_check(uuid, date, text),
  public._order_requote(uuid),
  public.order_approve(uuid, text, text, date, text, jsonb, text),
  public.order_item_unavailable(uuid, text),
  public.order_item_restore(uuid, text),
  public.order_request_data(uuid, text[], text),
  public.order_slot_load(date),
  public.order_reschedule(uuid, date, text, text),
  public.order_set_tow_band(uuid, text),
  public.order_set_tow_driver(uuid, text, text, text),
  public.order_margin_low(uuid)
from public, anon, authenticated;

grant execute on function
  public._order_detail_set(jsonb, text, text),
  public._order_slot_check(uuid, date, text),
  public._order_requote(uuid)
to service_role;

grant execute on function
  public.order_approve(uuid, text, text, date, text, jsonb, text),
  public.order_item_unavailable(uuid, text),
  public.order_item_restore(uuid, text),
  public.order_request_data(uuid, text[], text),
  public.order_slot_load(date),
  public.order_reschedule(uuid, date, text, text),
  public.order_set_tow_band(uuid, text),
  public.order_set_tow_driver(uuid, text, text, text),
  public.order_margin_low(uuid)
to authenticated, service_role;
