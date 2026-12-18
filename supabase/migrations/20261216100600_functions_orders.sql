-- دوال الأعمال (1): الطلب من الإرسال إلى التسليم، والدفع، والفواتير، والأسعار، والخصم.
-- كل دالة security definer بمسار بحث ثابت، وتتحقق بنفسها من auth.uid() وhas_permission()، وتعيد
-- حساب السعر والرسوم من الجداول (لا يُقبل سعر من المتصفح). الأخطاء رسائل ثابتة تترجمها الواجهة:
--   42501 forbidden · PT401 not_authenticated · PT404 not_found · PT429 rate_limited · P0001 الباقي.

-- ===================================================================================
-- مساعدات داخلية
-- ===================================================================================

create or replace function public._actor_type() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when auth.uid() is null then 'system'
    when exists (select 1 from public.staff s where s.id = auth.uid()) then 'staff'
    else 'customer'
  end
$$;

create or replace function public._request_event(
  p_request uuid,
  p_type text,
  p_from text default null,
  p_to text default null,
  p_data jsonb default null,
  p_actor_type text default null,
  p_late boolean default false
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.request_events (request_id, type, from_stage, to_stage, data, actor_type, actor_id, late)
  values (p_request, p_type, p_from, p_to, p_data, coalesce(p_actor_type, public._actor_type()), auth.uid(), p_late);
end
$$;

-- الطلب مقفولاً للتعديل، أو خطأ not_found
create or replace function public._lock_request(p_request uuid) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.requests;
begin
  select * into v from public.requests where id = p_request for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  return v;
end
$$;

-- الشروط المسماة لجدول الانتقالات (الخطة §6)
create or replace function public._request_condition(p_request public.requests, p_cond text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  case p_cond
    when 'priced' then
      return not exists (
          select 1 from public.request_items i
          where i.request_id = p_request.id and i.status = 'active' and i.unit_price is null
        )
        and not exists (
          select 1 from public.price_requests pr where pr.request_id = p_request.id and pr.status = 'open'
        )
        and (p_request.fulfillment is distinct from 'ship' or p_request.shipping_fee is not null);
    when 'paid' then
      return p_request.payment_status = 'paid';
    when 'paid_or_cash' then
      return p_request.payment_status = 'paid' or p_request.payment_type = 'cash';
    when 'matched' then
      return not exists (
        select 1 from public.request_items i
        where i.request_id = p_request.id and i.status = 'active' and i.item_type = 'part' and i.matched_at is null
      );
    when 'shipment' then
      return exists (
        select 1 from public.shipments s where s.request_id = p_request.id and s.kind in ('customer', 'reship')
      );
    when 'ship' then
      return p_request.fulfillment = 'ship';
    when 'not_ship' then
      return p_request.fulfillment is distinct from 'ship';
    when 'onsite' then
      return p_request.kind in ('booking', 'keys', 'tasfiya') or (p_request.kind = 'part' and p_request.fulfillment = 'fit');
    when 'unpaid' then
      return p_request.payment_status in ('unpaid', 'expired');
    else
      raise exception 'unknown_condition' using detail = p_cond;
  end case;
end
$$;

-- قاعدة الانتقال لنوع الطلب بصلاحية محددة (approve، confirm_payment، ship، cancel، customer)، أو null
create or replace function public._transition_row(p_kind text, p_from text, p_to text, p_permission text)
returns public.stage_transitions
language sql stable security definer set search_path = public, pg_temp as $$
  select t.* from public.stage_transitions t
  where t.from_stage = p_from and t.to_stage = p_to and t.permission = p_permission
    and (t.kind is null or t.kind = p_kind)
  order by t.kind nulls last
  limit 1
$$;

-- أول شرط لم يتحقق، أو null
create or replace function public._first_failed_condition(p_request public.requests, p_conds text[]) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  c text;
begin
  foreach c in array coalesce(p_conds, '{}') loop
    if not public._request_condition(p_request, c) then
      return c;
    end if;
  end loop;
  return null;
end
$$;

-- يرفض إن لم يتحقق شرط من شروط الانتقال
create or replace function public._require_conditions(p_request public.requests, p_conds text[]) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  c text;
begin
  foreach c in array coalesce(p_conds, '{}') loop
    if not public._request_condition(p_request, c) then
      raise exception 'condition_failed' using detail = c;
    end if;
  end loop;
end
$$;

-- يعيد حساب مجموع البنود والإجمالي (البند النشط بلا سعر يجعلهما null)
create or replace function public._recalc_request(p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_missing boolean;
  v_subtotal integer;
begin
  select bool_or(i.unit_price is null), coalesce(sum(i.unit_price * i.quantity), 0)
    into v_missing, v_subtotal
  from public.request_items i
  where i.request_id = p_request and i.status = 'active';
  update public.requests r set
    items_subtotal = case when coalesce(v_missing, false) then null else v_subtotal end,
    total = case
      when coalesce(v_missing, false) then null
      when r.fulfillment = 'ship' and r.shipping_fee is null then null
      else greatest(v_subtotal + coalesce(r.shipping_fee, 0) - coalesce(r.discount_amount, 0), 0)
    end
  where r.id = p_request;
end
$$;

-- يرجع حجز مخزون حائل غير المثبت (انتهاء المهلة أو الإلغاء)
create or replace function public._release_reservations(p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m record;
begin
  for m in
    select mv.inventory_id, mv.request_item_id, sum(case mv.reason when 'reserve' then mv.qty when 'release' then -mv.qty when 'commit' then -mv.qty else 0 end) as open_qty
    from public.inventory_moves mv
    where mv.request_id = p_request and mv.reason in ('reserve', 'release', 'commit')
    group by mv.inventory_id, mv.request_item_id
  loop
    if m.open_qty > 0 then
      update public.inventory set qty_reserved = greatest(qty_reserved - m.open_qty, 0) where id = m.inventory_id;
      insert into public.inventory_moves (inventory_id, qty, reason, request_id, request_item_id, actor)
      values (m.inventory_id, m.open_qty, 'release', p_request, m.request_item_id, auth.uid());
    end if;
  end loop;
end
$$;

-- يثبت الحجز بالدفع: الكمية تخرج من مخزون حائل
create or replace function public._commit_reservations(p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m record;
begin
  for m in
    select mv.inventory_id, mv.request_item_id, sum(case mv.reason when 'reserve' then mv.qty when 'release' then -mv.qty when 'commit' then -mv.qty else 0 end) as open_qty
    from public.inventory_moves mv
    where mv.request_id = p_request and mv.reason in ('reserve', 'release', 'commit')
    group by mv.inventory_id, mv.request_item_id
  loop
    if m.open_qty > 0 then
      update public.inventory set
        qty_reserved = greatest(qty_reserved - m.open_qty, 0),
        qty_hail = greatest(qty_hail - m.open_qty, 0)
      where id = m.inventory_id;
      insert into public.inventory_moves (inventory_id, qty, reason, request_id, request_item_id, actor)
      values (m.inventory_id, m.open_qty, 'commit', p_request, m.request_item_id, auth.uid());
    end if;
  end loop;
end
$$;

-- وثيقة الصيانة عند التسليم لطلب عُمل فيه على السيارة في المركز (القرار 12)
create or replace function public._issue_maintenance_document(p_request uuid) returns public.maintenance_documents
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_doc public.maintenance_documents;
  v_vehicle jsonb;
  v_services text[];
  v_now timestamptz := now();
  v_today date := public.riyadh_date(now());
begin
  select * into r from public.requests where id = p_request;
  update public.maintenance_documents set status = 'superseded' where request_id = p_request and status = 'valid';

  select jsonb_build_object(
    'make', coalesce(v.brand_ar, ''),
    'model', coalesce(v.model_ar, ''),
    'year', cv.year,
    'generation_code', coalesce(g.code, ''),
    'generation_label', g.label,
    'vin', coalesce(r.vin, cv.vin, ''),
    'vin_is_example', false,
    'label', case when r.vehicle_slug is null then nullif(r.vehicle_label, '') end
  ) into v_vehicle
  from (select 1) as one
  left join public.vehicles v on v.slug = r.vehicle_slug
  left join public.vehicle_generations g on g.id = r.vehicle_generation_id
  left join public.customer_vehicles cv on cv.id = r.vehicle_id;

  select coalesce(array_agg(s.label order by s.sort), array[r.service_label]) into v_services
  from public.request_services s where s.request_id = p_request;

  insert into public.maintenance_documents (
    token, number, request_id, issued_at, sample, status, customer_phone, vehicle, services, parts,
    electrical_readings, alignment_readings, photos, warranty_items
  ) values (
    public.random_token(),
    'TD-K-' || substr(r.code, 4),
    p_request,
    v_now,
    false,
    'valid',
    r.customer_phone,
    v_vehicle,
    v_services,
    coalesce((
      select jsonb_agg(jsonb_build_object('name', i.label, 'grade', gr.name, 'qty', i.quantity) order by i.sort)
      from public.request_items i
      left join public.grades gr on gr.key = i.grade
      where i.request_id = p_request and i.status = 'active' and i.item_type in ('part', 'key_set', 'tasfiya')
    ), '[]'),
    coalesce(r.kashfiya -> 'electrical_readings', '[]'),
    coalesce(r.kashfiya -> 'alignment_readings', '[]'),
    coalesce(r.kashfiya -> 'photos', '[]'),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'item', i.label || case when gr.name is not null then ' (' || gr.name || ')' else '' end,
        'months', i.warranty_months,
        'starts_at', to_char(v_today, 'YYYY-MM-DD'),
        'ends_at', case when i.warranty_months is not null
          then to_char(v_today + make_interval(months => i.warranty_months), 'YYYY-MM-DD') end
      ) order by i.sort)
      from public.request_items i
      left join public.grades gr on gr.key = i.grade
      where i.request_id = p_request and i.status = 'active' and i.item_type in ('part', 'key_set', 'tasfiya', 'labor')
    ), '[]')
  ) returning * into v_doc;
  return v_doc;
end
$$;

-- دخول مرحلة جديدة بآثارها وحدثها. يُستدعى بعد فحص الصلاحية والشروط في الدالة المستدعية
create or replace function public._enter_stage(
  p_request uuid,
  p_to text,
  p_reason text default null,
  p_actor_type text default null,
  p_data jsonb default null
) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_from text;
begin
  select * into r from public.requests where id = p_request for update;
  v_from := r.stage;

  update public.requests set
    stage = p_to,
    paused_ms = case
      when v_from = 'awaiting_data' and p_to <> 'awaiting_data' and awaiting_since is not null
        then paused_ms + floor(extract(epoch from (now() - awaiting_since)) * 1000)::bigint
      else paused_ms
    end,
    awaiting_since = case when p_to = 'awaiting_data' then coalesce(awaiting_since, now()) else null end,
    awaiting_fields = case
      when p_to = 'awaiting_data' then coalesce(
        (select array_agg(x) from jsonb_array_elements_text(p_data -> 'fields') as x), awaiting_fields)
      else null
    end,
    paid_at = case when p_to = 'paid' then coalesce(paid_at, now()) else paid_at end,
    delivered_at = case when p_to = 'delivered' then now() else delivered_at end,
    cancelled_at = case when p_to = 'cancelled' then now() else cancelled_at end,
    cancel_reason = case when p_to = 'cancelled' then p_reason else cancel_reason end
  where id = p_request
  returning * into r;

  if p_to = 'cancelled' then
    perform public._release_reservations(p_request);
    update public.price_requests set status = 'cancelled' where request_id = p_request and status = 'open';
    update public.discount_requests set status = 'rejected', decided_at = now(), decision_note = 'cancelled'
      where request_id = p_request and status = 'open';
  end if;

  if p_to = 'delivered' then
    if public._request_condition(r, 'onsite') then
      perform public._issue_maintenance_document(p_request);
    end if;
    insert into public.reviews (request_id, token) values (p_request, public.random_token())
    on conflict (request_id) do nothing;
  end if;

  perform public._request_event(
    p_request, 'stage', v_from, p_to,
    case when p_reason is null then p_data else coalesce(p_data, '{}') || jsonb_build_object('reason', p_reason) end,
    p_actor_type
  );
  perform public.log_activity('request.stage', 'requests', p_request::text,
    jsonb_build_object('stage', v_from), jsonb_build_object('stage', p_to, 'reason', p_reason));
  return r;
end
$$;

-- ===================================================================================
-- رسوم الشحن — نسخة SQL من shippingQuote في src/lib/domain/shipping.ts (اختبار التطابق يقارنهما)
-- ===================================================================================
--   ممنوع (blocked): الإعداد مطفأ (delivery_disabled)، مدينة غير موجودة (city_unknown) أو غير مفعلة
--   (city_inactive)، لا بنود (empty)، أو بند يمنع التوصيل بترتيب centre_only، not_shippable،
--   carrier_approval، missing_box، unknown_part.
--   الكراتين: كرتون واحد من مجموع حجوم وأوزان القطع، وكرتون لكل قطعة «كرتون مستقل». الوزن المحتسب لكل
--   كرتون = الأكبر بين الفعلي والحجم ÷ المعامل، مقرباً للأعلى بالخطوة. الكرتون المجمّع فوق الحد يُقسم
--   طروداً بأول ملاءمة تنازلية (بالوزن المحتسب للقطعة ثم مفتاحها)، والقطعة الواحدة فوق الحد طرد oversize.
--   المسار نقل مدن إذا وُجد نوع freight أو طرد oversize: شحنة واحدة بوزن كل القطع وشريحة نقل المدن.
--   الطرود: حد الشحن المجاني أولاً، ثم مجموع رسم شريحة كل طرد. بلا منطقة no_zone، وبلا شريحة no_rate
--   أو freight_quote ← needs_quote (طلب تسعير شحن للقائد).

-- تقريب للأعلى بالخطوة (roundUpToStep)، بست خانات كما في TS
create or replace function public._round_up_to_step(p_kg numeric, p_step numeric) returns numeric
language sql immutable as $$
  select case
    when p_step is null or p_step <= 0 then round(greatest(0, p_kg), 6)
    else round(ceil(round(round(greatest(0, p_kg), 6) / p_step, 6)) * p_step, 6)
  end
$$;

-- الوزن المحتسب لكرتون (cartonChargeableKg)
create or replace function public._chargeable_kg(p_weight numeric, p_volume numeric, p_divisor numeric, p_step numeric)
returns numeric
language sql immutable as $$
  select public._round_up_to_step(
    greatest(p_weight, case when p_divisor > 0 then round(p_volume / p_divisor, 6) else 0 end),
    p_step
  )
$$;

-- شريحة المنطقة والمسار للوزن (findRate): أصغر حد أعلى يغطيه، والأحدث سرياناً عند تكرار الحد
create or replace function public._find_rate(p_zone text, p_lane text, p_weight numeric, p_date date)
returns table (max_weight_kg numeric, fee integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.max_weight_kg, r.fee
  from (
    select distinct on (sr.max_weight_kg) sr.max_weight_kg, sr.fee
    from public.shipping_rates sr
    where sr.fee_zone_id = p_zone and sr.lane = p_lane
      and (p_date is null or sr.effective_from is null or sr.effective_from <= p_date)
    order by sr.max_weight_kg, sr.effective_from desc nulls last
  ) as r
  where r.max_weight_kg >= round(p_weight, 6)
  order by r.max_weight_kg
  limit 1
$$;

-- القطع في طرد: [{item_ref, quantity}] بترتيب أول ظهور
create or replace function public._parcel_items(p_units jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('item_ref', ref, 'quantity', n) order by first_at), '[]')
  from (
    select u ->> 'ref' as ref, count(*)::integer as n, min(o) as first_at
    from jsonb_array_elements(p_units) with ordinality as e(u, o)
    group by u ->> 'ref'
  ) as g
$$;

create or replace function public._shipping_quote(
  p_items jsonb,
  p_city_id text,
  p_subtotal integer default null,
  p_at timestamptz default now()
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_city public.cities;
  v_zone_name text;
  v_divisor numeric := coalesce(public.setting_num('volumetric_divisor'), 5000);
  -- بلا صف إعداد: 1 كجم، وقيمة null: بلا تقريب (كما في TS)
  v_step numeric := case when public.setting('weight_rounding_kg') is null then 1 else public.setting_num('weight_rounding_kg') end;
  v_max numeric := coalesce(public.setting_num('max_parcel_kg'), 30);
  v_free numeric := public.setting_num('free_shipping_threshold');
  v_rate_date date := public.riyadh_date(p_at);
  v_item jsonb;
  v_ord integer;
  v_qty integer;
  v_type text;
  v_ref text;
  v_pt public.part_types;
  v_lines jsonb := '[]';
  v_blocked jsonb := '[]';
  v_seen text[] := '{}';
  v_reason text;
  v_combined jsonb := '[]';
  v_cartons jsonb := '[]';
  v_unit jsonb;
  v_carton jsonb;
  v_parcels jsonb := '[]';
  v_w numeric;
  v_v numeric;
  v_whole numeric;
  v_uc numeric;
  v_bin_units jsonb[] := '{}';
  v_bin_w numeric[] := '{}';
  v_bin_v numeric[] := '{}';
  v_placed boolean;
  b integer;
  i integer;
  v_freight boolean := false;
  v_ground boolean := false;
  v_lane text;
  v_base jsonb;
  v_total numeric;
  v_all_w numeric := 0;
  v_all_v numeric := 0;
  v_charge numeric;
  v_rmax numeric;
  v_rfee integer;
  v_priced jsonb := '[]';
  v_fee integer := 0;
  v_missing_rate boolean := false;
  v_p jsonb;
  v_basis jsonb;
begin
  if not public.setting_bool('city_delivery_enabled', false) then
    return jsonb_build_object('status', 'blocked', 'fee', null, 'basis', null, 'reason', 'delivery_disabled', 'blocked_items', '[]'::jsonb);
  end if;
  select * into v_city from public.cities where id = p_city_id;
  if not found then
    return jsonb_build_object('status', 'blocked', 'fee', null, 'basis', null, 'reason', 'city_unknown', 'blocked_items', '[]'::jsonb);
  end if;
  if not v_city.active then
    return jsonb_build_object('status', 'blocked', 'fee', null, 'basis', null, 'reason', 'city_inactive', 'blocked_items', '[]'::jsonb);
  end if;

  -- البنود النشطة بكمية موجبة
  for v_item, v_ord in
    select e.value, e.ordinality::integer
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) with ordinality as e
  loop
    v_qty := case when jsonb_typeof(v_item -> 'quantity') = 'number' then greatest(floor((v_item ->> 'quantity')::numeric), 0)::integer else 0 end;
    if coalesce(v_item ->> 'status', 'active') <> 'active' or v_qty <= 0 then
      continue;
    end if;
    v_lines := v_lines || jsonb_build_object('ord', v_ord, 'type', coalesce(v_item ->> 'item_type', 'part'), 'ref', v_item ->> 'item_ref', 'qty', v_qty);
  end loop;
  if jsonb_array_length(v_lines) = 0 then
    return jsonb_build_object('status', 'blocked', 'fee', null, 'basis', null, 'reason', 'empty', 'blocked_items', '[]'::jsonb);
  end if;

  -- ما يمنع التوصيل (shippingBlockers)
  for v_item in select value from jsonb_array_elements(v_lines) loop
    v_type := v_item ->> 'type';
    v_ref := v_item ->> 'ref';
    if (v_type || '|' || coalesce(v_ref, '')) = any (v_seen) then
      continue;
    end if;
    v_seen := v_seen || (v_type || '|' || coalesce(v_ref, ''));
    v_reason := null;
    v_pt := null;
    if v_type <> 'part' then
      v_reason := 'not_shippable';
    else
      select * into v_pt from public.part_types where key = v_ref and published;
      if not found then
        v_reason := 'unknown_part';
      elsif v_pt.ship_policy = 'centre_only' then
        v_reason := 'centre_only';
      elsif v_pt.carrier_approval_required then
        v_reason := 'carrier_approval';
      elsif v_pt.default_box is null then
        v_reason := 'missing_box';
      end if;
    end if;
    if v_reason is not null then
      v_blocked := v_blocked || jsonb_build_object(
        'item_ref', v_ref, 'name', case when v_reason = 'not_shippable' or v_reason = 'unknown_part' then null else v_pt.name end,
        'reason', v_reason,
        'rank', array_position(array['centre_only', 'not_shippable', 'carrier_approval', 'missing_box', 'unknown_part'], v_reason),
        'ord', (v_item ->> 'ord')::integer
      );
    end if;
  end loop;
  if jsonb_array_length(v_blocked) > 0 then
    select jsonb_agg(x - 'rank' - 'ord' order by (x ->> 'rank')::integer, (x ->> 'ord')::integer) into v_blocked
    from jsonb_array_elements(v_blocked) as x;
    return jsonb_build_object('status', 'blocked', 'fee', null, 'basis', null, 'reason', v_blocked -> 0 ->> 'reason',
      'blocked_items', v_blocked, 'detail', v_blocked -> 0 ->> 'item_ref');
  end if;

  -- الكراتين (cartCartons): المجمّع أولاً ثم المستقلة بترتيب البنود
  for v_item in select value from jsonb_array_elements(v_lines) loop
    select * into v_pt from public.part_types where key = v_item ->> 'ref';
    if v_pt.ship_policy = 'freight' then v_freight := true; end if;
    if v_pt.ship_policy = 'ground_only' then v_ground := true; end if;
    v_unit := jsonb_build_object(
      'ref', v_pt.key,
      'w', (v_pt.default_box ->> 'weight_kg')::numeric,
      'v', (v_pt.default_box ->> 'l')::numeric * (v_pt.default_box ->> 'w')::numeric * (v_pt.default_box ->> 'h')::numeric
    );
    for i in 1 .. (v_item ->> 'qty')::integer loop
      if v_pt.separate_carton then
        v_cartons := v_cartons || jsonb_build_array(jsonb_build_object('separate', true, 'units', jsonb_build_array(v_unit)));
      else
        v_combined := v_combined || v_unit;
      end if;
    end loop;
  end loop;
  if jsonb_array_length(v_combined) > 0 then
    v_cartons := jsonb_build_array(jsonb_build_object('separate', false, 'units', v_combined)) || v_cartons;
  end if;

  -- الطرود (planParcels)
  for v_carton in select value from jsonb_array_elements(v_cartons) loop
    select coalesce(sum((u ->> 'w')::numeric), 0), coalesce(sum((u ->> 'v')::numeric), 0) into v_w, v_v
    from jsonb_array_elements(v_carton -> 'units') as u;
    v_whole := public._chargeable_kg(v_w, v_v, v_divisor, v_step);
    if v_whole <= v_max or (v_carton ->> 'separate')::boolean or jsonb_array_length(v_carton -> 'units') <= 1 then
      v_parcels := v_parcels || jsonb_build_object('units', v_carton -> 'units', 'w', v_w, 'v', v_v, 'chargeable', v_whole, 'oversize', v_whole > v_max);
      continue;
    end if;
    v_bin_units := '{}';
    v_bin_w := '{}';
    v_bin_v := '{}';
    for v_unit in
      select u from jsonb_array_elements(v_carton -> 'units') with ordinality as e(u, o)
      order by public._chargeable_kg((u ->> 'w')::numeric, (u ->> 'v')::numeric, v_divisor, v_step) desc,
               (u ->> 'ref') collate "C", o
    loop
      v_uc := public._chargeable_kg((v_unit ->> 'w')::numeric, (v_unit ->> 'v')::numeric, v_divisor, v_step);
      if v_uc > v_max then
        v_parcels := v_parcels || jsonb_build_object('units', jsonb_build_array(v_unit), 'w', (v_unit ->> 'w')::numeric,
          'v', (v_unit ->> 'v')::numeric, 'chargeable', v_uc, 'oversize', true);
        continue;
      end if;
      v_placed := false;
      for b in 1 .. coalesce(array_length(v_bin_w, 1), 0) loop
        if public._chargeable_kg(v_bin_w[b] + (v_unit ->> 'w')::numeric, v_bin_v[b] + (v_unit ->> 'v')::numeric, v_divisor, v_step) <= v_max then
          v_bin_units[b] := v_bin_units[b] || v_unit;
          v_bin_w[b] := v_bin_w[b] + (v_unit ->> 'w')::numeric;
          v_bin_v[b] := v_bin_v[b] + (v_unit ->> 'v')::numeric;
          v_placed := true;
          exit;
        end if;
      end loop;
      if not v_placed then
        v_bin_units := v_bin_units || jsonb_build_array(v_unit);
        v_bin_w := v_bin_w || (v_unit ->> 'w')::numeric;
        v_bin_v := v_bin_v || (v_unit ->> 'v')::numeric;
      end if;
    end loop;
    for b in 1 .. coalesce(array_length(v_bin_w, 1), 0) loop
      v_charge := public._chargeable_kg(v_bin_w[b], v_bin_v[b], v_divisor, v_step);
      v_parcels := v_parcels || jsonb_build_object('units', v_bin_units[b], 'w', v_bin_w[b], 'v', v_bin_v[b],
        'chargeable', v_charge, 'oversize', v_charge > v_max);
    end loop;
  end loop;

  if exists (select 1 from jsonb_array_elements(v_parcels) as p where (p ->> 'oversize')::boolean) then
    v_freight := true;
  end if;
  v_lane := case when v_freight then 'freight' else 'parcel' end;
  select z.name into v_zone_name from public.fee_zones z where z.id = v_city.fee_zone_id;
  v_base := jsonb_build_object(
    'city_id', v_city.id, 'zone_id', v_city.fee_zone_id, 'zone_name', v_zone_name, 'lane', v_lane,
    'divisor', trim_scale(v_divisor), 'step_kg', trim_scale(v_step), 'max_parcel_kg', trim_scale(v_max),
    'ground_only', v_ground, 'rate_date', to_char(v_rate_date, 'YYYY-MM-DD')
  );

  if v_lane = 'freight' then
    -- شحنة نقل مدن واحدة بكل الكراتين: وزنها المحتسب من مجموعها
    select coalesce(sum((u ->> 'w')::numeric), 0), coalesce(sum((u ->> 'v')::numeric), 0) into v_all_w, v_all_v
    from jsonb_array_elements(v_cartons) as c, jsonb_array_elements(c -> 'units') as u;
    v_charge := public._chargeable_kg(v_all_w, v_all_v, v_divisor, v_step);
    for v_carton in select value from jsonb_array_elements(v_cartons) loop
      select coalesce(sum((u ->> 'w')::numeric), 0), coalesce(sum((u ->> 'v')::numeric), 0) into v_w, v_v
      from jsonb_array_elements(v_carton -> 'units') as u;
      v_whole := public._chargeable_kg(v_w, v_v, v_divisor, v_step);
      v_priced := v_priced || jsonb_build_object('chargeable_kg', trim_scale(v_whole), 'actual_kg', trim_scale(round(v_w, 6)),
        'volume_cm3', trim_scale(round(v_v, 6)), 'oversize', v_whole > v_max, 'fee', null, 'rate_max_kg', null,
        'items', public._parcel_items(v_carton -> 'units'));
    end loop;
    v_rmax := null;
    v_rfee := null;
    if v_city.fee_zone_id is not null then
      select f.max_weight_kg, f.fee into v_rmax, v_rfee from public._find_rate(v_city.fee_zone_id, 'freight', v_charge, v_rate_date) as f;
    end if;
    v_basis := v_base || jsonb_build_object('chargeable_kg', trim_scale(v_charge), 'rate_max_kg', trim_scale(v_rmax),
      'parcels', v_priced, 'free_shipping', false);
    if v_city.fee_zone_id is null then
      return jsonb_build_object('status', 'needs_quote', 'fee', null, 'basis', v_basis, 'reason', 'no_zone', 'blocked_items', '[]'::jsonb);
    end if;
    if v_rfee is null then
      return jsonb_build_object('status', 'needs_quote', 'fee', null, 'basis', v_basis, 'reason', 'freight_quote', 'blocked_items', '[]'::jsonb);
    end if;
    return jsonb_build_object('status', 'ok', 'fee', v_rfee, 'basis', v_basis, 'reason', null, 'blocked_items', '[]'::jsonb);
  end if;

  select round(coalesce(sum((p ->> 'chargeable')::numeric), 0), 6) into v_total from jsonb_array_elements(v_parcels) as p;
  if v_free is not null and p_subtotal is not null and p_subtotal >= v_free then
    select coalesce(jsonb_agg(jsonb_build_object('chargeable_kg', trim_scale((p ->> 'chargeable')::numeric),
        'actual_kg', trim_scale(round((p ->> 'w')::numeric, 6)), 'volume_cm3', trim_scale(round((p ->> 'v')::numeric, 6)),
        'oversize', (p ->> 'oversize')::boolean, 'fee', null, 'rate_max_kg', null, 'items', public._parcel_items(p -> 'units')) order by o), '[]')
      into v_priced
    from jsonb_array_elements(v_parcels) with ordinality as e(p, o);
    v_basis := v_base || jsonb_build_object('chargeable_kg', trim_scale(v_total), 'rate_max_kg', null, 'parcels', v_priced, 'free_shipping', true);
    return jsonb_build_object('status', 'ok', 'fee', 0, 'basis', v_basis, 'reason', null, 'blocked_items', '[]'::jsonb);
  end if;

  for v_p in select value from jsonb_array_elements(v_parcels) loop
    v_rmax := null;
    v_rfee := null;
    if v_city.fee_zone_id is not null then
      select f.max_weight_kg, f.fee into v_rmax, v_rfee
      from public._find_rate(v_city.fee_zone_id, 'parcel', (v_p ->> 'chargeable')::numeric, v_rate_date) as f;
    end if;
    if v_rfee is null then
      v_missing_rate := true;
    else
      v_fee := v_fee + v_rfee;
    end if;
    v_priced := v_priced || jsonb_build_object('chargeable_kg', trim_scale((v_p ->> 'chargeable')::numeric),
      'actual_kg', trim_scale(round((v_p ->> 'w')::numeric, 6)), 'volume_cm3', trim_scale(round((v_p ->> 'v')::numeric, 6)),
      'oversize', (v_p ->> 'oversize')::boolean, 'fee', v_rfee, 'rate_max_kg', trim_scale(v_rmax),
      'items', public._parcel_items(v_p -> 'units'));
  end loop;
  v_basis := v_base || jsonb_build_object('chargeable_kg', trim_scale(v_total), 'rate_max_kg', null, 'parcels', v_priced, 'free_shipping', false);
  if v_city.fee_zone_id is null then
    return jsonb_build_object('status', 'needs_quote', 'fee', null, 'basis', v_basis, 'reason', 'no_zone', 'blocked_items', '[]'::jsonb);
  end if;
  if v_missing_rate then
    return jsonb_build_object('status', 'needs_quote', 'fee', null, 'basis', v_basis, 'reason', 'no_rate', 'blocked_items', '[]'::jsonb);
  end if;
  return jsonb_build_object('status', 'ok', 'fee', v_fee, 'basis', v_basis, 'reason', null, 'blocked_items', '[]'::jsonb);
end
$$;

-- رسوم الشحن للموقع قبل الإرسال (نفس حساب الخادم). p_subtotal مجموع البنود لحد الشحن المجاني
create or replace function public.quote_shipping(p_items jsonb, p_city_id text, p_subtotal integer default null)
returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public._shipping_quote(p_items, p_city_id, p_subtotal, now())
$$;

-- العنوان الكامل (addressGaps في src/lib/domain/address.ts): المستلم (حرفان فأكثر) وجواله، والمدينة،
-- والحي، والعنوان المختصر. رقم المبنى والرقم الإضافي والرمز البريدي والموقع اختيارية
create or replace function public._address_complete(p_address uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select length(btrim(a.recipient_name)) >= 2
      and a.recipient_phone ~ '^05[0-9]{8}$'
      and a.city_id is not null
      and length(btrim(coalesce(a.district, ''))) > 0
      and coalesce(a.short_address, '') ~ '^[A-Z]{4}[0-9]{4}$'
    from public.addresses a where a.id = p_address
  ), false)
$$;

-- ===================================================================================
-- العميل: صفه، وإرسال الطلب، والإلغاء، والاستئناف، وتصحيح العنوان
-- ===================================================================================

-- صف العميل من جلسة الجوال (Supabase Phone Auth): الجوال من الجلسة لا من المتصفح
create or replace function public.ensure_customer(p_name text default null) returns public.customers
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_raw text := regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g');
  v_phone text;
  v_name text := nullif(btrim(p_name), '');
  v_row public.customers;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;
  if exists (select 1 from public.staff s where s.id = v_uid) then
    raise exception 'staff_account' using errcode = '42501';
  end if;
  v_phone := case
    when v_raw ~ '^9665[0-9]{8}$' then '0' || substr(v_raw, 4)
    when v_raw ~ '^05[0-9]{8}$' then v_raw
  end;
  if v_phone is null then
    raise exception 'phone_required' using errcode = '22023';
  end if;
  if v_name is not null and length(v_name) > 60 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  insert into public.customers as c (id, phone, name)
  values (v_uid, v_phone, v_name)
  on conflict (id) do update set name = coalesce(excluded.name, c.name), phone = excluded.phone
  returning * into v_row;
  return v_row;
end
$$;

-- إرسال الطلب (§4.3): يعيد حساب كل سعر من prices والرسوم من المنطقة والشرائح والكرتون الافتراضي،
-- ويرفض التوصيل الممنوع، ويضع «بانتظار بيانات منك» إن نقص رقم الهيكل أو العنوان، وينشئ طلبات
-- التسعير للبنود بلا سعر، ونفس idempotency_key يرجع نفس الطلب.
create or replace function public.submit_order(payload jsonb) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_customer public.customers;
  v_key text := nullif(btrim(payload ->> 'idempotency_key'), '');
  v_req public.requests;
  v_kind text := payload ->> 'kind';
  v_fulfillment text := nullif(payload ->> 'fulfillment', '');
  v_items jsonb := coalesce(payload -> 'items', '[]');
  v_services jsonb := coalesce(payload -> 'services', '[]');
  v_vehicle jsonb := coalesce(payload -> 'vehicle', '{}');
  v_vehicle_slug text := nullif(payload -> 'vehicle' ->> 'vehicle_slug', '');
  v_vehicle_gen text := nullif(payload -> 'vehicle' ->> 'generation_id', '');
  v_vehicle_label text := coalesce(nullif(btrim(payload -> 'vehicle' ->> 'label'), ''), '');
  v_vehicle_id uuid := nullif(payload -> 'vehicle' ->> 'vehicle_id', '')::uuid;
  v_city text := nullif(payload ->> 'city_id', '');
  v_address uuid := nullif(payload ->> 'address_id', '')::uuid;
  v_vin text := nullif(upper(btrim(payload ->> 'vin')), '');
  v_istimara uuid := nullif(payload ->> 'istimara_media_id', '')::uuid;
  v_name text;
  v_consent_text text := nullif(btrim(payload -> 'consent' ->> 'text'), '');
  v_problem text := nullif(btrim(payload ->> 'problem_text'), '');
  v_slot_date date := nullif(payload ->> 'slot_date', '')::date;
  v_slot_time text := nullif(payload ->> 'slot_time', '');
  v_service_key text := nullif(btrim(payload ->> 'service_key'), '');
  v_service_label text := nullif(btrim(payload ->> 'service_label'), '');
  v_lines jsonb := '[]';
  v_item jsonb;
  v_ord integer;
  v_type text;
  v_ref text;
  v_grade text;
  v_qty integer;
  v_gen text;
  v_label text;
  v_ivehicle jsonb;
  v_price public.resolved_price;
  v_rules public.booking_rules;
  v_missing text[] := '{}';
  v_quote jsonb;
  v_fee integer;
  v_subtotal integer;
  v_total integer;
  v_all_priced boolean := true;
  v_code text;
  v_stage text;
  v_line jsonb;
  v_item_id uuid;
  v_has_other boolean := false;
  v_cap integer;
  v_spec text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;
  select * into v_customer from public.customers where id = v_uid;
  if not found then
    raise exception 'no_customer' using errcode = '42501';
  end if;
  if v_key is null or length(v_key) < 8 or length(v_key) > 100 then
    raise exception 'idempotency_key_required' using errcode = '22023';
  end if;

  -- نفس المفتاح يرجع نفس الطلب
  select * into v_req from public.requests where idempotency_key = v_key;
  if found then
    if v_req.customer_id <> v_uid then
      raise exception 'idempotency_conflict' using errcode = '23505';
    end if;
    return v_req;
  end if;

  if v_customer.blocked then
    raise exception 'customer_blocked' using errcode = '42501';
  end if;
  if not public.hit_rate_limit('submit_order:' || v_uid::text, 600, 20) then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;

  if v_kind is null or v_kind not in ('booking', 'keys', 'part', 'tasfiya', 'tow') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  v_name := coalesce(nullif(btrim(payload ->> 'customer_name'), ''), v_customer.name);
  if v_name is null or length(v_name) > 60 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if coalesce(payload -> 'consent' ->> 'order_messages', 'false') <> 'true' or v_consent_text is null then
    raise exception 'consent_required' using errcode = '22023';
  end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) > 50 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if v_vehicle_gen is not null and not exists (select 1 from public.vehicle_generations g where g.id = v_vehicle_gen) then
    raise exception 'unknown_generation' using errcode = '22023', detail = v_vehicle_gen;
  end if;
  if v_vehicle_id is not null and not exists (
    select 1 from public.customer_vehicles cv where cv.id = v_vehicle_id and cv.customer_id = v_uid
  ) then
    v_vehicle_id := null;
  end if;

  -- خدمات الحجز
  if v_kind = 'booking' then
    if jsonb_typeof(v_services) <> 'array' or jsonb_array_length(v_services) = 0 or jsonb_array_length(v_services) > 10 then
      raise exception 'services_required' using errcode = '22023';
    end if;
    for v_item in select value from jsonb_array_elements(v_services) loop
      if nullif(v_item ->> 'service_slug', '') is null then
        v_has_other := true;
      elsif not exists (select 1 from public.services s where s.slug = v_item ->> 'service_slug' and s.published) then
        raise exception 'unknown_service' using errcode = '22023', detail = v_item ->> 'service_slug';
      end if;
    end loop;
    if v_has_other and (v_problem is null or length(v_problem) < 5 or length(v_problem) > 300) then
      raise exception 'problem_text_required' using errcode = '22023';
    end if;
    if not v_has_other then
      v_problem := null;
    end if;
    -- بنود شغل اليد من الخدمات إن لم تُرسل بنود
    if jsonb_array_length(v_items) = 0 then
      select coalesce(jsonb_agg(jsonb_build_object(
        'item_type', 'labor',
        'item_ref', coalesce(nullif(s.value ->> 'service_slug', ''), 'other'),
        'label', s.value ->> 'label',
        'quantity', 1
      ) order by s.ordinality), '[]') into v_items
      from jsonb_array_elements(v_services) with ordinality as s;
    end if;
    if v_slot_date is null or v_slot_time is null then
      raise exception 'slot_required' using errcode = '22023';
    end if;
  else
    v_problem := null;
  end if;

  -- الموعد في المركز: قواعد الحجز وسعة المجموعة
  if v_slot_date is not null then
    select * into v_rules from public.booking_rules where id = 1;
    if v_slot_time is null or v_slot_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or not exists (select 1 from public.booking_periods bp where v_slot_time = any (bp.slots)) then
      raise exception 'invalid_slot' using errcode = '22023';
    end if;
    if extract(dow from v_slot_date)::smallint = any (coalesce(v_rules.closed_weekdays, '{5}'))
       or v_slot_date < public.riyadh_date() + coalesce(v_rules.min_lead_days, 1)
       or v_slot_date > public.riyadh_date() + make_interval(months => coalesce(v_rules.window_months, 3))
       or exists (
         select 1 from jsonb_array_elements(coalesce(public.setting('holidays'), '[]')) as h
         where h ->> 'date' = to_char(v_slot_date, 'YYYY-MM-DD')
       ) then
      raise exception 'invalid_slot' using errcode = '22023';
    end if;
    if v_kind = 'booking' then
      for v_spec in
        select distinct s.specialty
        from jsonb_array_elements(v_services) as x
        join public.services s on s.slug = x ->> 'service_slug'
      loop
        v_cap := (public.setting('slot_capacity') ->> v_spec)::integer;
        if v_cap is not null and (
          select count(distinct r.id)
          from public.requests r
          join public.request_services rs on rs.request_id = r.id
          join public.services s on s.slug = rs.service_slug
          where r.kind = 'booking' and r.stage <> 'cancelled'
            and coalesce(r.approved_date, r.slot_date) = v_slot_date
            and coalesce(r.approved_time, r.slot_time) = v_slot_time
            and s.specialty = v_spec
        ) >= v_cap then
          raise exception 'slot_full' using errcode = '22023', detail = v_spec;
        end if;
      end loop;
    end if;
  end if;

  -- بند افتراضي لما لا يحمل بنوداً: طقم لم يُحدَّد أو سطحة بلا شريحة (يُسعَّر لهذا الطلب)
  if jsonb_array_length(v_items) = 0 then
    if v_kind = 'keys' then
      v_items := jsonb_build_array(jsonb_build_object('item_type', 'key_set', 'item_ref', null, 'quantity', 1,
        'label', coalesce(v_service_label, 'key_set')));
    elsif v_kind = 'tow' then
      v_items := jsonb_build_array(jsonb_build_object('item_type', 'tow', 'item_ref', null, 'quantity', 1,
        'label', coalesce(v_service_label, 'tow')));
    else
      raise exception 'items_required' using errcode = '22023';
    end if;
  end if;

  -- البنود: النوع والمرجع والجودة والسعر من الجداول
  for v_item, v_ord in select e.value, e.ordinality from jsonb_array_elements(v_items) with ordinality as e loop
    v_type := v_item ->> 'item_type';
    v_ref := nullif(v_item ->> 'item_ref', '');
    v_grade := nullif(v_item ->> 'grade', '');
    if coalesce(v_item ->> 'quantity', '1') !~ '^[0-9]{1,3}$' then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_qty := coalesce((v_item ->> 'quantity')::integer, 1);
    if v_qty < 1 or v_qty > 20 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_ivehicle := case
      when jsonb_typeof(v_item -> 'vehicle') = 'object' then jsonb_build_object(
        'vehicle_slug', nullif(v_item -> 'vehicle' ->> 'vehicle_slug', ''),
        'generation_id', nullif(v_item -> 'vehicle' ->> 'generation_id', ''),
        'label', coalesce(v_item -> 'vehicle' ->> 'label', ''))
      when v_vehicle_label <> '' or v_vehicle_slug is not null then jsonb_build_object(
        'vehicle_slug', v_vehicle_slug, 'generation_id', v_vehicle_gen, 'label', v_vehicle_label)
    end;
    v_gen := nullif(v_ivehicle ->> 'generation_id', '');
    if v_gen is not null and not exists (select 1 from public.vehicle_generations g where g.id = v_gen) then
      raise exception 'unknown_generation' using errcode = '22023', detail = v_gen;
    end if;

    if v_type = 'part' then
      if v_kind <> 'part' then raise exception 'item_not_allowed' using errcode = '22023', detail = v_type; end if;
      select t.name into v_label from public.part_types t where t.key = v_ref and t.published;
      if not found then raise exception 'unknown_item' using errcode = '22023', detail = v_ref; end if;
      if v_grade is null or not exists (select 1 from public.grades g where g.key = v_grade) then
        raise exception 'grade_required' using errcode = '22023', detail = v_ref;
      end if;
    elsif v_type = 'key_set' then
      if v_kind <> 'keys' then raise exception 'item_not_allowed' using errcode = '22023', detail = v_type; end if;
      v_grade := null;
      if v_ref is null then
        v_label := coalesce(nullif(btrim(v_item ->> 'label'), ''), v_service_label, 'key_set');
      else
        select k.name, k.generation_id into v_label, v_gen from public.key_sets k where k.id = v_ref and k.published;
        if not found then raise exception 'unknown_item' using errcode = '22023', detail = v_ref; end if;
      end if;
    elsif v_type = 'tasfiya' then
      if v_kind <> 'tasfiya' then raise exception 'item_not_allowed' using errcode = '22023', detail = v_type; end if;
      select o.title into v_label from public.tasfiya_offers o where o.slug = v_ref and o.published;
      if not found then raise exception 'unknown_item' using errcode = '22023', detail = v_ref; end if;
      if v_grade is null or not exists (select 1 from public.grades g where g.key = v_grade) then
        raise exception 'grade_required' using errcode = '22023', detail = v_ref;
      end if;
    elsif v_type = 'labor' then
      if v_kind <> 'booking' then raise exception 'item_not_allowed' using errcode = '22023', detail = v_type; end if;
      v_grade := null;
      if v_ref = 'other' then
        v_label := coalesce(nullif(btrim(v_item ->> 'label'), ''), 'other');
      else
        select s.name into v_label from public.services s where s.slug = v_ref and s.published;
        if not found then raise exception 'unknown_service' using errcode = '22023', detail = v_ref; end if;
      end if;
    elsif v_type = 'tow' then
      if v_kind <> 'tow' then raise exception 'item_not_allowed' using errcode = '22023', detail = v_type; end if;
      v_grade := null;
      v_label := coalesce(nullif(btrim(v_item ->> 'label'), ''), v_service_label, 'tow');
      if v_ref is not null and not exists (
        select 1 from jsonb_array_elements(coalesce(public.setting('tow_bands'), '[]')) as b where b ->> 'key' = v_ref
      ) then
        raise exception 'unknown_item' using errcode = '22023', detail = v_ref;
      end if;
    else
      raise exception 'invalid_item_type' using errcode = '22023', detail = v_type;
    end if;

    if v_ref is null then
      v_price := row(null, null, null, null, null)::public.resolved_price;
    else
      v_price := public.resolve_price(v_type, v_ref, v_grade, v_gen);
    end if;
    if v_price.available is false then
      raise exception 'item_unavailable' using errcode = '22023', detail = v_ref;
    end if;
    if v_price.price is null then
      v_all_priced := false;
    end if;
    v_lines := v_lines || jsonb_build_object(
      'sort', v_ord, 'item_type', v_type, 'item_ref', v_ref, 'label', v_label, 'grade', v_grade,
      'quantity', v_qty, 'vehicle', v_ivehicle, 'generation_id', v_gen,
      'unit_price', v_price.price, 'warranty_months', v_price.warranty_months
    );
  end loop;

  -- طريقة الاستلام (طلبات القطع)
  if v_kind = 'part' then
    if v_fulfillment is null or v_fulfillment not in ('fit', 'pickup', 'ship', 'local') then
      raise exception 'fulfillment_required' using errcode = '22023';
    end if;
  else
    v_fulfillment := null;
  end if;

  if v_vin is not null and v_vin !~ '^[A-HJ-NPR-Z0-9]{17}$' then
    raise exception 'invalid_vin' using errcode = '22023';
  end if;
  if v_istimara is not null and not exists (
    select 1 from public.media m where m.id = v_istimara and m.uploaded_by = v_uid
  ) then
    raise exception 'unknown_media' using errcode = '22023';
  end if;

  if v_fulfillment = 'local' and not public.setting_bool('local_delivery_enabled', false) then
    raise exception 'local_delivery_disabled' using errcode = '22023';
  end if;

  -- مجموع البنود (null إن بقي بند بلا سعر) — قبل الرسوم لحد الشحن المجاني
  if v_all_priced then
    select coalesce(sum((l ->> 'unit_price')::integer * (l ->> 'quantity')::integer), 0) into v_subtotal
    from jsonb_array_elements(v_lines) as l;
  end if;

  if v_fulfillment = 'ship' then
    if not public.setting_bool('city_delivery_enabled', false) then
      raise exception 'delivery_disabled' using errcode = '22023';
    end if;
    if v_city is null then
      raise exception 'city_required' using errcode = '22023';
    end if;
    v_quote := public._shipping_quote(v_lines, v_city, v_subtotal, now());
    if v_quote ->> 'status' = 'blocked' then
      raise exception '%', v_quote ->> 'reason' using errcode = '22023', detail = coalesce(v_quote ->> 'detail', '');
    end if;
    v_fee := (v_quote ->> 'fee')::integer;
    if v_address is not null and not exists (
      select 1 from public.addresses a where a.id = v_address and a.customer_id = v_uid and a.city_id = v_city
    ) then
      raise exception 'address_city_mismatch' using errcode = '22023';
    end if;
  elsif v_fulfillment = 'local' then
    v_city := null;
    if v_address is not null and not exists (
      select 1 from public.addresses a where a.id = v_address and a.customer_id = v_uid
    ) then
      raise exception 'unknown_address' using errcode = '22023';
    end if;
  else
    v_city := null;
    v_address := null;
  end if;

  -- «بانتظار بيانات منك» (orderDataGaps): رقم الهيكل المطلوب للتوصيل وصورة الاستمارة بديله، والعنوان الكامل
  if v_fulfillment in ('ship', 'local') then
    if public.setting_bool('vin_required_for_delivery', true) and v_vin is null and v_istimara is null
       and exists (
         select 1 from jsonb_array_elements(v_lines) as l
         join public.part_types t on t.key = l ->> 'item_ref'
         where l ->> 'item_type' = 'part' and not t.vin_exempt
       ) then
      v_missing := v_missing || 'vin'::text;
    end if;
    if not public._address_complete(v_address) then
      v_missing := v_missing || 'address'::text;
    end if;
  end if;

  if v_subtotal is not null and (v_fulfillment is distinct from 'ship' or v_fee is not null) then
    v_total := v_subtotal + coalesce(v_fee, 0);
  end if;

  v_stage := case when array_length(v_missing, 1) > 0 then 'awaiting_data' else 'requested' end;
  v_code := 'TD-' || lpad(public.next_counter('request_code')::text, 5, '0');

  begin
    insert into public.requests (
      code, kind, stage, payment_status, customer_id, idempotency_key, customer_name, customer_phone,
      vehicle_id, vehicle_slug, vehicle_label, vehicle_generation_id, service_key, service_label, problem_text,
      slot_date, slot_time, notes, details, promise_days_min, promise_days_max, fulfillment, city_id, address_id,
      vin, istimara_media_id, items_subtotal, shipping_fee, total, fee_basis, submitted_at, awaiting_since, awaiting_fields
    ) values (
      v_code, v_kind, v_stage, 'unpaid', v_uid, v_key, v_name, v_customer.phone,
      v_vehicle_id, v_vehicle_slug, v_vehicle_label, v_vehicle_gen,
      coalesce(v_service_key, v_lines -> 0 ->> 'item_ref', v_kind),
      coalesce(v_service_label, v_lines -> 0 ->> 'label', v_kind),
      v_problem, v_slot_date, v_slot_time, coalesce(left(payload ->> 'notes', 1000), ''),
      case when jsonb_typeof(payload -> 'details') = 'array' then payload -> 'details' else '[]' end,
      nullif(payload ->> 'promise_days_min', '')::smallint, nullif(payload ->> 'promise_days_max', '')::smallint,
      v_fulfillment, v_city, v_address, v_vin, v_istimara, v_subtotal, v_fee, v_total,
      case when v_quote is not null then coalesce(v_quote -> 'basis', '{}') || jsonb_build_object('status', v_quote ->> 'status', 'reason', v_quote ->> 'reason') end,
      now(),
      case when v_stage = 'awaiting_data' then now() end,
      case when v_stage = 'awaiting_data' then v_missing end
    ) returning * into v_req;
  exception when unique_violation then
    -- إرسال متزامن بنفس المفتاح: يرجع الطلب الذي سبقه
    select * into v_req from public.requests where idempotency_key = v_key;
    if found and v_req.customer_id = v_uid then
      return v_req;
    end if;
    raise;
  end;

  for v_line in select value from jsonb_array_elements(v_lines) loop
    insert into public.request_items (request_id, sort, item_type, item_ref, label, grade, quantity, vehicle, unit_price, warranty_months)
    values (
      v_req.id, (v_line ->> 'sort')::smallint, v_line ->> 'item_type', v_line ->> 'item_ref', v_line ->> 'label',
      v_line ->> 'grade', (v_line ->> 'quantity')::smallint,
      case when jsonb_typeof(v_line -> 'vehicle') = 'object' then v_line -> 'vehicle' end,
      (v_line ->> 'unit_price')::integer, (v_line ->> 'warranty_months')::smallint
    ) returning id into v_item_id;
    if v_line ->> 'unit_price' is null then
      insert into public.price_requests (request_id, request_item_id, item_type, item_ref, grade, generation_id)
      values (v_req.id, v_item_id, v_line ->> 'item_type', v_line ->> 'item_ref', v_line ->> 'grade', v_line ->> 'generation_id');
    end if;
  end loop;

  if v_kind = 'booking' then
    insert into public.request_services (request_id, sort, service_slug, label)
    select v_req.id, s.ordinality, nullif(s.value ->> 'service_slug', ''), coalesce(nullif(btrim(s.value ->> 'label'), ''), 'other')
    from jsonb_array_elements(v_services) with ordinality as s;
  end if;

  if v_fulfillment = 'ship' and v_quote ->> 'status' = 'needs_quote' then
    insert into public.price_requests (request_id, item_type, item_ref)
    values (v_req.id, 'shipping', v_city);
  end if;

  update public.customers set
    name = v_name,
    order_messages_consent_at = now(),
    order_messages_consent_text = left(v_consent_text, 1000),
    marketing_consent = case when payload -> 'consent' ? 'marketing' then coalesce((payload -> 'consent' ->> 'marketing')::boolean, false) else marketing_consent end,
    marketing_consent_at = case when payload -> 'consent' ? 'marketing' then now() else marketing_consent_at end
  where id = v_uid;

  perform public._request_event(v_req.id, 'stage', null, v_stage,
    case when v_stage = 'awaiting_data' then jsonb_build_object('fields', to_jsonb(v_missing)) end, 'customer');
  return v_req;
end
$$;

-- انتقال مرحلة (الملحق ب 7.1) — نسخة canTransition في src/lib/domain/transitions.ts: يقفل الصف ويرفض
-- المرحلة المتوقعة الخاطئة، ثم بالترتيب: same_stage، final (delivered وcancelled)، no_rule، الصلاحية
-- (forbidden)، ثم أول شرط ناقص (condition_failed وتفصيله اسم الشرط). يكفي صف واحد يملكه الفاعل وتتحقق
-- كل شروطه. الاعتماد والدفع لهما دالتاهما (approve_request وconfirm_payment).
create or replace function public.transition_request(
  p_request uuid,
  p_expected text,
  p_to text,
  p_reason text default null
) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  t public.stage_transitions;
  v_owned integer := 0;
  v_failed text;
  v_first_failed text;
  v_rule public.stage_transitions;
  v_first_perm text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;
  r := public._lock_request(p_request);
  if r.stage <> p_expected then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if p_to = r.stage then
    raise exception 'same_stage' using detail = r.stage;
  end if;
  if r.stage in ('delivered', 'cancelled') then
    raise exception 'final' using detail = r.stage;
  end if;

  for t in
    select * from public.stage_transitions st
    where st.from_stage = r.stage and st.to_stage = p_to and (st.kind is null or st.kind = r.kind)
    order by st.id
  loop
    v_first_perm := coalesce(v_first_perm, t.permission);
    if (t.permission = 'customer' and r.customer_id = auth.uid())
       or (t.permission <> 'customer' and public.has_permission(t.permission)) then
      v_owned := v_owned + 1;
      v_failed := public._first_failed_condition(r, t.requires);
      if v_failed is null then
        v_rule := t;
        exit;
      end if;
      v_first_failed := coalesce(v_first_failed, v_failed);
    end if;
  end loop;

  if v_first_perm is null then
    raise exception 'no_rule' using detail = r.stage || '->' || p_to;
  end if;
  if p_to in ('confirmed', 'paid') then
    raise exception 'use_dedicated_function' using detail = p_to;
  end if;
  if v_owned = 0 then
    raise exception 'forbidden' using errcode = '42501', detail = v_first_perm;
  end if;
  if v_rule.id is null then
    raise exception 'condition_failed' using detail = v_first_failed;
  end if;
  if v_rule.permission <> 'customer' and p_to = 'cancelled' and nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required';
  end if;
  return public._enter_stage(p_request, p_to, nullif(btrim(p_reason), ''),
    case when v_rule.permission = 'customer' then 'customer' else 'staff' end);
end
$$;

-- تغيير يدوي من مرحلة نهائية (delivered أو cancelled) للقائد وحده، بسبب مكتوب ويُسجَّل في النشاط (الخطة §6)
create or replace function public.force_request_stage(p_request uuid, p_expected text, p_to text, p_reason text)
returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
begin
  if not public.is_leader() then
    raise exception 'forbidden' using errcode = '42501', detail = 'leader';
  end if;
  r := public._lock_request(p_request);
  if r.stage <> p_expected then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if r.stage not in ('delivered', 'cancelled') then
    raise exception 'not_final' using detail = r.stage;
  end if;
  if p_to is null or p_to = r.stage or p_to not in (
    'requested', 'awaiting_data', 'confirmed', 'paid', 'prep', 'install', 'ready', 'shipped', 'delivered', 'cancelled'
  ) then
    raise exception 'invalid_stage' using errcode = '22023';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update public.requests set
    delivered_at = case when p_to = 'delivered' then delivered_at else null end,
    cancelled_at = case when p_to = 'cancelled' then cancelled_at else null end,
    cancel_reason = case when p_to = 'cancelled' then cancel_reason else null end
  where id = r.id;
  perform public.log_activity('request.force_stage', 'requests', r.id::text,
    jsonb_build_object('stage', r.stage), jsonb_build_object('stage', p_to, 'reason', btrim(p_reason)));
  return public._enter_stage(r.id, p_to, btrim(p_reason), 'staff', jsonb_build_object('forced', true));
end
$$;

-- العميل يلغي طلبه قبل الدفع من «طلباتي» (الملحق ب 6.2)
create or replace function public.customer_cancel(p_request uuid, p_reason text default null) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
begin
  if not public.owns_request(p_request) then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  select * into r from public.requests where id = p_request;
  return public.transition_request(p_request, r.stage, 'cancelled', coalesce(nullif(btrim(p_reason), ''), 'customer'));
end
$$;

-- العميل يكمل «بانتظار بيانات منك»: رقم الهيكل أو صورة الاستمارة أو العنوان، فيستأنف العدّاد
create or replace function public.customer_resume(p_request uuid, p_data jsonb) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_uid uuid := auth.uid();
  v_vin text := nullif(upper(btrim(p_data ->> 'vin')), '');
  v_istimara uuid := nullif(p_data ->> 'istimara_media_id', '')::uuid;
  v_address uuid := nullif(p_data ->> 'address_id', '')::uuid;
  v_missing text[] := '{}';
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;
  r := public._lock_request(p_request);
  if r.customer_id <> v_uid then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  if r.stage <> 'awaiting_data' then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if v_vin is not null then
    if v_vin !~ '^[A-HJ-NPR-Z0-9]{17}$' then
      raise exception 'invalid_vin' using errcode = '22023';
    end if;
    r.vin := v_vin;
  end if;
  if v_istimara is not null then
    if not exists (select 1 from public.media m where m.id = v_istimara and m.uploaded_by = v_uid) then
      raise exception 'unknown_media' using errcode = '22023';
    end if;
    r.istimara_media_id := v_istimara;
  end if;
  if v_address is not null then
    if not exists (
      select 1 from public.addresses a
      where a.id = v_address and a.customer_id = v_uid and (r.city_id is null or a.city_id = r.city_id)
    ) then
      raise exception 'address_city_mismatch' using errcode = '22023';
    end if;
    r.address_id := v_address;
  end if;

  if r.fulfillment in ('ship', 'local') and not public._address_complete(r.address_id) then
    v_missing := v_missing || 'address'::text;
  end if;
  if r.fulfillment in ('ship', 'local') and public.setting_bool('vin_required_for_delivery', true)
     and r.vin is null and r.istimara_media_id is null
     and exists (
       select 1 from public.request_items i join public.part_types t on t.key = i.item_ref
       where i.request_id = r.id and i.status = 'active' and i.item_type = 'part' and not t.vin_exempt
     ) then
    v_missing := v_missing || 'vin'::text;
  end if;

  update public.requests set
    vin = r.vin, istimara_media_id = r.istimara_media_id, address_id = r.address_id,
    awaiting_fields = case when array_length(v_missing, 1) > 0 then v_missing end
  where id = r.id;
  perform public._request_event(r.id, 'edit', null, null,
    jsonb_build_object('vin', v_vin is not null, 'istimara', v_istimara is not null, 'address_id', v_address), 'customer');

  if array_length(v_missing, 1) > 0 then
    select * into r from public.requests where id = r.id;
    return r;
  end if;
  return public.transition_request(r.id, 'awaiting_data', 'requested', null);
end
$$;

-- «صحّح العنوان» (الملحق ب 5.4): تعديل مباشر قبل البوليصة داخل المدينة نفسها، وغيره طلب للمشرف
create or replace function public.customer_update_address(p_request uuid, p_address_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_uid uuid := auth.uid();
  a public.addresses;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;
  r := public._lock_request(p_request);
  if r.customer_id <> v_uid then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  if r.fulfillment not in ('ship', 'local') or r.fulfillment is null then
    raise exception 'not_delivery';
  end if;
  if r.stage in ('shipped', 'delivered', 'cancelled') then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  select * into a from public.addresses where id = p_address_id and customer_id = v_uid;
  if not found then
    raise exception 'unknown_address' using errcode = '22023';
  end if;

  if not exists (select 1 from public.shipments s where s.request_id = r.id)
     and (r.city_id is null or a.city_id = r.city_id) then
    update public.requests set
      address_id = a.id,
      approval_snapshot = case when approval_snapshot is null then null
        else jsonb_set(approval_snapshot, '{address}', to_jsonb(a)) end
    where id = r.id;
    perform public._request_event(r.id, 'edit', null, null, jsonb_build_object('address_id', a.id), 'customer');
    return jsonb_build_object('status', 'updated');
  end if;

  update public.requests set needs_attention = 'address_change' where id = r.id;
  perform public._request_event(r.id, 'edit', null, null,
    jsonb_build_object('requested_address_id', a.id, 'city_id', a.city_id), 'customer');
  return jsonb_build_object('status', 'requested');
end
$$;

-- ===================================================================================
-- اللوحة: الاعتماد والرسائل والدفع والاسترداد
-- ===================================================================================

-- «اعتمد» (§5.3): المبلغ محسوب من البنود والرسوم، والمشرف يختار الموعد ونوع المبلغ والمصدر فقط.
-- p_reservations: [{request_item_id, inventory_id, quantity}] من مخزون حائل حين يكون المصدر حائل
create or replace function public.approve_request(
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
  t public.stage_transitions;
  v_pct numeric;
  v_amount integer;
  v_res jsonb;
  v_inv public.inventory;
  v_qty integer;
  v_address jsonb;
  v_city jsonb;
  v_lane jsonb;
  v_snapshot jsonb;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.stage <> p_expected or r.stage <> 'requested' then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  t := public._transition_row(r.kind, 'requested', 'confirmed', 'approve');
  if t.id is null then
    raise exception 'no_rule' using detail = 'requested->confirmed';
  end if;
  perform public._require_conditions(r, t.requires);

  if p_payment_type is null or p_payment_type not in ('full', 'deposit', 'cash') then
    raise exception 'invalid_payment_type' using errcode = '22023';
  end if;
  -- allowedPaymentTypes: التوصيل (للمدن أو داخل حائل) بالمبلغ كاملاً فقط، والعربون بنسبة القائد بين 1 و99
  if r.fulfillment in ('ship', 'local') and p_payment_type <> 'full' then
    raise exception 'delivery_requires_full' using errcode = '22023';
  end if;
  v_pct := public.setting_num('deposit_percent');
  if p_payment_type = 'deposit' and (v_pct is null or v_pct <= 0 or v_pct >= 100) then
    raise exception 'deposit_disabled' using errcode = '22023';
  end if;

  if r.kind = 'part' then
    if p_origin_id is null or not exists (select 1 from public.origins o where o.id = p_origin_id) then
      raise exception 'origin_required' using errcode = '22023';
    end if;
  elsif p_origin_id is not null then
    p_origin_id := null;
  end if;

  if p_approved_time is not null and p_approved_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'invalid_slot' using errcode = '22023';
  end if;

  -- حجز مخزون حائل (يرفض ما يتجاوز المتاح)
  if jsonb_typeof(coalesce(p_reservations, '[]')) <> 'array' then
    raise exception 'invalid_reservations' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(p_reservations, '[]')) > 0 and p_origin_id is distinct from 'hail' then
    raise exception 'reservations_need_hail' using errcode = '22023';
  end if;
  for v_res in select value from jsonb_array_elements(coalesce(p_reservations, '[]')) loop
    v_qty := coalesce((v_res ->> 'quantity')::integer, 0);
    if v_qty < 1 or not exists (
      select 1 from public.request_items i
      where i.id = (v_res ->> 'request_item_id')::uuid and i.request_id = r.id and i.status = 'active' and i.item_type = 'part'
        and i.quantity >= v_qty
    ) then
      raise exception 'invalid_reservations' using errcode = '22023';
    end if;
    select * into v_inv from public.inventory where id = (v_res ->> 'inventory_id')::uuid for update;
    if not found or not v_inv.available or v_inv.qty_hail - v_inv.qty_reserved < v_qty then
      raise exception 'insufficient_stock' using errcode = '22023', detail = coalesce(v_inv.sku, v_res ->> 'inventory_id');
    end if;
    update public.inventory set qty_reserved = qty_reserved + v_qty where id = v_inv.id;
    insert into public.inventory_moves (inventory_id, qty, reason, request_id, request_item_id, actor)
    values (v_inv.id, v_qty, 'reserve', r.id, (v_res ->> 'request_item_id')::uuid, auth.uid());
  end loop;

  perform public._recalc_request(r.id);
  select * into r from public.requests where id = r.id;
  if r.total is null then
    raise exception 'condition_failed' using detail = 'priced';
  end if;
  v_amount := case p_payment_type
    when 'deposit' then round(r.total::numeric * v_pct / 100)::integer
    else r.total
  end;

  update public.request_items set price_locked_at = now()
  where request_id = r.id and status = 'active' and price_locked_at is null;

  select to_jsonb(a) into v_address from public.addresses a where a.id = r.address_id;
  select jsonb_build_object('id', c.id, 'name_ar', c.name_ar, 'name_en', c.name_en, 'carrier_codes', c.carrier_codes,
      'delivery_method', c.delivery_method -> p_origin_id) into v_city
  from public.cities c where c.id = r.city_id;
  select jsonb_build_object('ship_days_min', l.ship_days_min, 'ship_days_max', l.ship_days_max) into v_lane
  from public.city_lanes l where l.city_id = r.city_id and l.origin_id = p_origin_id;

  v_snapshot := jsonb_build_object(
    'recipient', case when v_address is not null
      then jsonb_build_object('name', v_address ->> 'recipient_name', 'phone', v_address ->> 'recipient_phone')
      else jsonb_build_object('name', r.customer_name, 'phone', r.customer_phone) end,
    'address', v_address,
    'city', v_city,
    'origin_id', p_origin_id,
    'fee_basis', r.fee_basis,
    'shipping_fee', r.shipping_fee,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'item_type', i.item_type, 'item_ref', i.item_ref, 'label', i.label, 'grade', i.grade,
        'quantity', i.quantity, 'unit_price', i.unit_price, 'warranty_months', i.warranty_months, 'vehicle', i.vehicle
      ) order by i.sort), '[]')
      from public.request_items i where i.request_id = r.id and i.status = 'active'
    ),
    'removed_items', (
      select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'label', i.label, 'status', i.status) order by i.sort), '[]')
      from public.request_items i where i.request_id = r.id and i.status <> 'active'
    ),
    'items_subtotal', r.items_subtotal,
    'discount_amount', r.discount_amount,
    'total', r.total,
    'payment_type', p_payment_type,
    'amount', v_amount,
    'deposit_percent', case when p_payment_type = 'deposit' then v_pct end,
    'promise', jsonb_build_object('days_min', r.promise_days_min, 'days_max', r.promise_days_max, 'lane', v_lane),
    'return_days', public.setting_num('return_days'),
    'policy_versions', (
      select coalesce(jsonb_object_agg(p.slug, p.version), '{}') from public.policies p where p.slug in ('shipping', 'returns')
    ),
    'approved_at', now()
  );

  update public.requests set
    approved_date = coalesce(p_approved_date, slot_date),
    approved_time = coalesce(p_approved_time, slot_time),
    amount = v_amount,
    payment_type = p_payment_type,
    deposit_percent = case when p_payment_type = 'deposit' then v_pct::smallint end,
    origin_id = p_origin_id,
    approved_at = now(),
    approved_by = auth.uid(),
    approval_snapshot = v_snapshot
  where id = r.id;

  return public._enter_stage(r.id, 'confirmed', null, 'staff',
    jsonb_build_object('payment_type', p_payment_type, 'amount', v_amount, 'origin_id', p_origin_id));
end
$$;

-- فتح رسالة واتساب يُسجَّل «فُتحت» ولا يبدأ مهلة الدفع (الملحق ب 9.3)
create or replace function public.mark_message_opened(p_request uuid, p_template_key text, p_body text)
returns public.notifications
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row public.notifications;
begin
  if not (public.has_permission('approve') or public.has_permission('confirm_payment') or public.has_permission('ship')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.requests where id = p_request) then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  if nullif(btrim(p_template_key), '') is null or nullif(btrim(p_body), '') is null or length(p_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  insert into public.notifications (request_id, template_key, channel, body, opened_by, opened_at)
  values (p_request, p_template_key, 'wa_link', p_body, auth.uid(), now())
  returning * into v_row;
  perform public._request_event(p_request, 'notification', null, null,
    jsonb_build_object('notification_id', v_row.id, 'template_key', p_template_key, 'opened', true), 'staff');
  return v_row;
end
$$;

-- «أرسلتها» يسجّل الإرسال ويبدأ مهلة الدفع، ورابط جديد بعد انتهاء المهلة يعيد حالة الدفع «غير مدفوع»
create or replace function public.mark_payment_link_sent(p_request uuid, p_notification uuid default null)
returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
begin
  if not (public.has_permission('approve') or public.has_permission('confirm_payment')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  r := public._lock_request(p_request);
  if r.stage <> 'confirmed' or r.payment_status not in ('unpaid', 'expired') or r.payment_type = 'cash' then
    raise exception 'not_awaiting_payment' using detail = r.stage || '/' || r.payment_status;
  end if;
  update public.requests set payment_link_sent_at = now(), payment_status = 'unpaid' where id = r.id
  returning * into r;
  if p_notification is not null then
    update public.notifications set sent_by = auth.uid(), sent_at = now()
    where id = p_notification and request_id = r.id;
  end if;
  perform public._request_event(r.id, 'payment', null, null,
    jsonb_build_object('link_sent', true, 'notification_id', p_notification), 'staff');
  perform public.log_activity('request.payment_link_sent', 'requests', r.id::text, null,
    jsonb_build_object('payment_link_sent_at', r.payment_link_sent_at));
  return r;
end
$$;

-- انتهاء مهلة الدفع: حالة دفع لا مرحلة، ويرجع حجز المخزون (اللوحة تستدعيها حين تحسب انتهاء المهلة)
create or replace function public.expire_payment(p_request uuid) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
begin
  if not (public.has_permission('approve') or public.has_permission('confirm_payment')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  r := public._lock_request(p_request);
  if r.stage <> 'confirmed' or r.payment_status <> 'unpaid' or r.payment_link_sent_at is null then
    raise exception 'not_awaiting_payment' using detail = r.stage || '/' || r.payment_status;
  end if;
  update public.requests set payment_status = 'expired' where id = r.id returning * into r;
  perform public._release_reservations(r.id);
  perform public._request_event(r.id, 'payment', null, null, jsonb_build_object('expired', true), 'staff');
  return r;
end
$$;

-- «أكّد الدفع» (§5.3): كاش أو رابط يدوي برقم مرجع فريد. يثبت حجز المخزون، وينقل «معتمد» إلى «مدفوع»
create or replace function public.confirm_payment(
  p_request uuid,
  p_method text,
  p_amount integer,
  p_reference text default null,
  p_note text default null
) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  t public.stage_transitions;
  v_payment public.payments;
  v_net integer;
begin
  if not public.has_permission('confirm_payment') then
    raise exception 'forbidden' using errcode = '42501', detail = 'confirm_payment';
  end if;
  r := public._lock_request(p_request);
  if r.stage in ('requested', 'awaiting_data', 'cancelled') or r.amount is null then
    raise exception 'not_awaiting_payment' using detail = r.stage;
  end if;
  if p_method is null or p_method not in ('cash', 'manual_link') then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  if p_method = 'manual_link' and nullif(btrim(p_reference), '') is null then
    raise exception 'reference_required' using errcode = '22023';
  end if;
  if p_method = 'cash' and r.fulfillment = 'ship' then
    raise exception 'cash_not_allowed_for_delivery' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;

  begin
    insert into public.payments (request_id, kind, method, amount, reference, actor, note)
    values (r.id, 'payment', p_method, p_amount, nullif(btrim(p_reference), ''), auth.uid(), nullif(btrim(p_note), ''))
    returning * into v_payment;
  exception when unique_violation then
    raise exception 'duplicate_reference' using errcode = '23505';
  end;

  select coalesce(sum(case p.kind when 'payment' then p.amount else -p.amount end), 0) into v_net
  from public.payments p where p.request_id = r.id;

  perform public._request_event(r.id, 'payment', null, null,
    jsonb_build_object('payment_id', v_payment.id, 'method', p_method, 'amount', p_amount, 'reference', v_payment.reference), 'staff');
  perform public.log_activity('payment.confirm', 'requests', r.id::text, null, to_jsonb(v_payment));

  if v_net >= r.amount and r.payment_status <> 'paid' then
    update public.requests set payment_status = 'paid', paid_at = coalesce(paid_at, now()), payment_confirmation = p_method
    where id = r.id returning * into r;
    perform public._commit_reservations(r.id);
    if r.stage = 'confirmed' then
      t := public._transition_row(r.kind, 'confirmed', 'paid', 'confirm_payment');
      if t.id is not null then
        perform public._require_conditions(r, t.requires);
        return public._enter_stage(r.id, 'paid', null, 'staff');
      end if;
    end if;
  end if;
  select * into r from public.requests where id = r.id;
  return r;
end
$$;

-- «استرد» بصلاحية الاسترداد
create or replace function public.refund_payment(
  p_request uuid,
  p_amount integer,
  p_reason text,
  p_method text default 'cash',
  p_reference text default null
) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_paid integer;
  v_refunded integer;
  v_row public.payments;
begin
  if not public.has_permission('refund') then
    raise exception 'forbidden' using errcode = '42501', detail = 'refund';
  end if;
  r := public._lock_request(p_request);
  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('cash', 'manual_link') then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  select coalesce(sum(p.amount) filter (where p.kind = 'payment'), 0), coalesce(sum(p.amount) filter (where p.kind = 'refund'), 0)
    into v_paid, v_refunded
  from public.payments p where p.request_id = r.id;
  if p_amount is null or p_amount <= 0 or p_amount > v_paid - v_refunded then
    raise exception 'refund_exceeds_paid' using errcode = '22023';
  end if;
  begin
    insert into public.payments (request_id, kind, method, amount, reference, actor, note)
    values (r.id, 'refund', p_method, p_amount, nullif(btrim(p_reference), ''), auth.uid(), btrim(p_reason))
    returning * into v_row;
  exception when unique_violation then
    raise exception 'duplicate_reference' using errcode = '23505';
  end;
  update public.requests set
    payment_status = case when v_refunded + p_amount >= v_paid then 'refunded' else 'partially_refunded' end
  where id = r.id returning * into r;
  perform public._request_event(r.id, 'payment', null, null,
    jsonb_build_object('refund_id', v_row.id, 'amount', p_amount, 'reason', btrim(p_reason)), 'staff');
  perform public.log_activity('payment.refund', 'requests', r.id::text, null, to_jsonb(v_row));
  return r;
end
$$;

-- ===================================================================================
-- الفواتير (§5.8 والقرار 14)
-- ===================================================================================

-- نوع الفاتورة: «مبيعات» من تاريخ سريان إلغاء التسجيل، وإلا حسب الوضع
create or replace function public._invoice_type(p_at timestamptz) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v jsonb := coalesce(public.setting('vat'), '{}');
  v_date date;
begin
  if coalesce(v ->> 'deregistration_effective_date', '') ~ '^\d{4}-\d{2}-\d{2}$' then
    v_date := (v ->> 'deregistration_effective_date')::date;
    if public.riyadh_date(p_at) >= v_date then
      return 'sales';
    end if;
  end if;
  return case when v ->> 'mode' = 'registered' then 'simplified_tax' else 'sales' end;
end
$$;

-- رمز QR للفاتورة الضريبية المبسطة: Base64 لـ TLV (1 البائع، 2 الرقم الضريبي، 3 الوقت ISO بتوقيت UTC،
-- 4 الإجمالي، 5 الضريبة) — نفس zatcaQrTlv في src/lib/domain/vat.ts
create or replace function public.zatca_qr_tlv(p_seller text, p_vat_number text, p_at timestamptz, p_total integer, p_vat integer)
returns text
language plpgsql immutable as $$
declare
  v_out bytea := ''::bytea;
  v_vals text[] := array[
    coalesce(p_seller, ''),
    coalesce(p_vat_number, ''),
    to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    to_char(p_total / 100.0, 'FM9999999990.00'),
    to_char(p_vat / 100.0, 'FM9999999990.00')
  ];
  v_bytes bytea;
  i integer;
begin
  for i in 1 .. 5 loop
    v_bytes := convert_to(v_vals[i], 'UTF8');
    v_out := v_out || decode(lpad(to_hex(i), 2, '0') || lpad(to_hex(octet_length(v_bytes)), 2, '0'), 'hex') || v_bytes;
  end loop;
  return replace(encode(v_out, 'base64'), E'\n', '');
end
$$;

create or replace function public.issue_invoice(p_request uuid) returns public.invoices
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_inv public.invoices;
  v_type text;
  v_center jsonb := coalesce(public.setting('center'), '{}');
  v_vat jsonb := coalesce(public.setting('vat'), '{}');
  v_lines jsonb;
  v_subtotal integer;
  v_total integer;
  v_vat_amount integer;
  v_now timestamptz := now();
  v_seller jsonb;
begin
  if not (public.has_permission('confirm_payment') or public.has_permission('approve')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  r := public._lock_request(p_request);
  if r.payment_status not in ('paid', 'partially_refunded') then
    raise exception 'not_paid' using detail = r.payment_status;
  end if;
  -- فاتورة سارية للطلب ترجع كما هي
  select i.* into v_inv from public.invoices i
  where i.id = r.invoice_id and i.kind = 'invoice'
    and not exists (select 1 from public.invoices c where c.original_invoice_id = i.id);
  if found then
    return v_inv;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'request_item_id', i.id, 'item_type', i.item_type, 'label', i.label, 'grade', i.grade, 'grade_name', g.name,
      'brand', i.brand, 'part_number', i.part_number, 'quantity', i.quantity, 'unit_price', i.unit_price,
      'total', i.unit_price * i.quantity, 'warranty_months', i.warranty_months
    ) order by i.sort), '[]')
    into v_lines
  from public.request_items i
  left join public.grades g on g.key = i.grade
  where i.request_id = r.id and i.status = 'active';
  if coalesce(r.shipping_fee, 0) > 0 then
    v_lines := v_lines || jsonb_build_object('item_type', 'shipping', 'label', 'shipping', 'quantity', 1,
      'unit_price', r.shipping_fee, 'total', r.shipping_fee, 'warranty_months', null);
  end if;
  if coalesce(r.discount_amount, 0) > 0 then
    v_lines := v_lines || jsonb_build_object('item_type', 'discount', 'label', 'discount', 'quantity', 1,
      'unit_price', -r.discount_amount, 'total', -r.discount_amount, 'warranty_months', null);
  end if;
  select coalesce(sum((l ->> 'total')::integer), 0) into v_subtotal from jsonb_array_elements(v_lines) as l;
  v_total := greatest(v_subtotal, 0);
  v_type := public._invoice_type(v_now);
  -- السعر نهائي للعميل في الوضعين، وفي «مسجّل» تُحسب الضريبة من داخله
  v_vat_amount := case when v_type = 'simplified_tax' then round(v_total::numeric * 15 / 115)::integer else 0 end;
  v_seller := jsonb_build_object(
    'name', coalesce(v_center ->> 'legal_name', (select legal_name from public.site where id = 1)),
    'unified_number', coalesce(v_center ->> 'unified_number', (select unified_number from public.site where id = 1)),
    'address', v_center ->> 'invoice_address',
    'vat_number', case when v_type = 'simplified_tax' then v_vat ->> 'vat_number' end
  );

  insert into public.invoices (
    number, kind, type, is_trial, request_id, token, issued_at, lines, subtotal, vat_amount, total, seller, buyer,
    qr_payload, issued_by
  ) values (
    public.next_counter('invoice'), 'invoice', v_type, public.setting_bool('trial_mode', true), r.id, public.random_token(),
    v_now, v_lines, v_subtotal, v_vat_amount, v_total, v_seller,
    jsonb_build_object('name', nullif(btrim(r.customer_name), ''), 'phone', public.mask_phone(r.customer_phone)),
    case when v_type = 'simplified_tax' and nullif(v_seller ->> 'vat_number', '') is not null
      then public.zatca_qr_tlv(v_seller ->> 'name', v_seller ->> 'vat_number', v_now, v_total, v_vat_amount) end,
    auth.uid()
  ) returning * into v_inv;

  update public.requests set invoice_id = v_inv.id where id = r.id;
  perform public._request_event(r.id, 'payment', null, null,
    jsonb_build_object('invoice_id', v_inv.id, 'number', v_inv.number, 'type', v_inv.type), 'staff');
  perform public.log_activity('invoice.issue', 'invoices', v_inv.id::text, null,
    jsonb_build_object('number', v_inv.number, 'type', v_inv.type, 'total', v_inv.total, 'request_id', r.id));
  return v_inv;
end
$$;

-- الإلغاء بإشعار دائن لا بالحذف، ويأخذ نوع فاتورته الأصلية
create or replace function public.issue_credit_note(p_invoice uuid, p_reason text default null) returns public.invoices
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_orig public.invoices;
  v_note public.invoices;
  v_now timestamptz := now();
begin
  if not public.has_permission('refund') then
    raise exception 'forbidden' using errcode = '42501', detail = 'refund';
  end if;
  select * into v_orig from public.invoices where id = p_invoice for update;
  if not found or v_orig.kind <> 'invoice' then
    raise exception 'not_found' using errcode = 'PT404', detail = 'invoice';
  end if;
  if exists (select 1 from public.invoices c where c.original_invoice_id = v_orig.id) then
    raise exception 'already_credited';
  end if;
  insert into public.invoices (
    number, kind, original_invoice_id, type, is_trial, request_id, token, issued_at, lines, subtotal, vat_amount,
    total, seller, buyer, qr_payload, issued_by
  ) values (
    public.next_counter('credit_note'), 'credit_note', v_orig.id, v_orig.type, v_orig.is_trial, v_orig.request_id,
    public.random_token(), v_now, v_orig.lines, v_orig.subtotal, v_orig.vat_amount, v_orig.total, v_orig.seller,
    v_orig.buyer,
    case when v_orig.type = 'simplified_tax' and nullif(v_orig.seller ->> 'vat_number', '') is not null
      then public.zatca_qr_tlv(v_orig.seller ->> 'name', v_orig.seller ->> 'vat_number', v_now, v_orig.total, v_orig.vat_amount) end,
    auth.uid()
  ) returning * into v_note;
  update public.requests set invoice_id = null where id = v_orig.request_id and invoice_id = v_orig.id;
  perform public._request_event(v_orig.request_id, 'payment', null, null,
    jsonb_build_object('credit_note_id', v_note.id, 'number', v_note.number, 'original_invoice_id', v_orig.id,
      'reason', nullif(btrim(p_reason), '')), 'staff');
  perform public.log_activity('invoice.credit_note', 'invoices', v_note.id::text, to_jsonb(v_orig) - 'token',
    jsonb_build_object('number', v_note.number, 'reason', nullif(btrim(p_reason), '')));
  return v_note;
end
$$;

-- الرمز يُبطَل ويُعاد إصداره من اللوحة (الملحق ب 5.5)
create or replace function public.revoke_invoice_token(p_invoice uuid) returns public.invoices
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.invoices;
begin
  if not (public.has_permission('confirm_payment') or public.has_permission('approve')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.invoices set token = public.random_token(), token_revoked_at = now()
  where id = p_invoice returning * into v;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'invoice';
  end if;
  perform public.log_activity('invoice.token_revoked', 'invoices', v.id::text, null, jsonb_build_object('number', v.number));
  return v;
end
$$;

-- ===================================================================================
-- الأسعار (القائد وحده بـ aal2)
-- ===================================================================================

-- يسعّر البنود المفتوحة التي صار لها سعر بعد تغيير في جدول الأسعار
create or replace function public._refresh_price_requests(p_item_type text, p_item_ref text, p_grade text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  pr record;
  v public.resolved_price;
begin
  for pr in
    select * from public.price_requests
    where status = 'open' and item_type = p_item_type and item_ref = p_item_ref and grade is not distinct from p_grade
    for update
  loop
    v := public.resolve_price(pr.item_type, pr.item_ref, pr.grade, pr.generation_id);
    if v.price is not null then
      update public.request_items set unit_price = v.price, warranty_months = v.warranty_months
      where id = pr.request_item_id and price_locked_at is null;
      update public.price_requests set status = 'priced', priced_at = now(), priced_by = auth.uid(), priced_scope = v.scope
      where id = pr.id;
      perform public._recalc_request(pr.request_id);
      perform public._request_event(pr.request_id, 'price', null, null,
        jsonb_build_object('price_request_id', pr.id, 'request_item_id', pr.request_item_id, 'scope', v.scope), 'staff');
    end if;
  end loop;
end
$$;

-- مرجع البند موجود لنوعه، والجودة لما يحتاجها
create or replace function public._validate_price_key(p_item_type text, p_item_ref text, p_grade text, p_generation_id text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_item_type not in ('part', 'labor', 'key_set', 'tasfiya', 'tow') then
    raise exception 'invalid_item_type' using errcode = '22023', detail = p_item_type;
  end if;
  if p_item_type in ('part', 'tasfiya') then
    if p_grade is null or not exists (select 1 from public.grades g where g.key = p_grade) then
      raise exception 'grade_required' using errcode = '22023', detail = p_item_ref;
    end if;
  elsif p_grade is not null then
    raise exception 'grade_not_allowed' using errcode = '22023', detail = p_item_ref;
  end if;
  if (p_item_type = 'part' and not exists (select 1 from public.part_types t where t.key = p_item_ref))
     or (p_item_type = 'labor' and p_item_ref <> 'other' and not exists (select 1 from public.services s where s.slug = p_item_ref))
     or (p_item_type = 'key_set' and not exists (select 1 from public.key_sets k where k.id = p_item_ref))
     or (p_item_type = 'tasfiya' and not exists (select 1 from public.tasfiya_offers o where o.slug = p_item_ref))
     or (p_item_type = 'tow' and not exists (
       select 1 from jsonb_array_elements(coalesce(public.setting('tow_bands'), '[]')) as b where b ->> 'key' = p_item_ref)) then
    raise exception 'unknown_item' using errcode = '22023', detail = p_item_type || ':' || p_item_ref;
  end if;
  if p_generation_id is not null and not exists (select 1 from public.vehicle_generations g where g.id = p_generation_id) then
    raise exception 'unknown_generation' using errcode = '22023', detail = p_generation_id;
  end if;
end
$$;

-- يكتب حقول صف سعر (المفتاح الموجود في p_values يُكتب، وnull يمسح) ويسجّل كل تغيير
create or replace function public._set_price_row(
  p_item_type text,
  p_item_ref text,
  p_grade text,
  p_generation_id text,
  p_values jsonb,
  p_source text,
  p_batch uuid
) returns public.prices
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old public.prices;
  v_new public.prices;
  v_field text;
  v_cost_old integer;
  v_cost_new integer;
begin
  if jsonb_typeof(coalesce(p_values, '{}')) <> 'object' then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  perform public._validate_price_key(p_item_type, p_item_ref, p_grade, p_generation_id);
  if p_values ? 'price' and p_values -> 'price' <> 'null'::jsonb
     and (jsonb_typeof(p_values -> 'price') <> 'number' or (p_values ->> 'price')::numeric < 0
          or (p_values ->> 'price')::numeric <> trunc((p_values ->> 'price')::numeric)) then
    raise exception 'invalid_price' using errcode = '22023', detail = p_item_ref;
  end if;
  if p_values ? 'warranty_months' and p_values -> 'warranty_months' <> 'null'::jsonb
     and (jsonb_typeof(p_values -> 'warranty_months') <> 'number' or (p_values ->> 'warranty_months')::numeric not between 0 and 120
          or (p_values ->> 'warranty_months')::numeric <> trunc((p_values ->> 'warranty_months')::numeric)) then
    raise exception 'invalid_warranty' using errcode = '22023', detail = p_item_ref;
  end if;
  if p_values ? 'available' and p_values -> 'available' <> 'null'::jsonb and jsonb_typeof(p_values -> 'available') <> 'boolean' then
    raise exception 'invalid_available' using errcode = '22023', detail = p_item_ref;
  end if;
  if p_values ? 'cost' and p_values -> 'cost' <> 'null'::jsonb
     and (jsonb_typeof(p_values -> 'cost') <> 'number' or (p_values ->> 'cost')::numeric < 0
          or (p_values ->> 'cost')::numeric <> trunc((p_values ->> 'cost')::numeric)) then
    raise exception 'invalid_cost' using errcode = '22023', detail = p_item_ref;
  end if;

  select * into v_old from public.prices p
  where p.item_type = p_item_type and p.item_ref = p_item_ref
    and p.grade is not distinct from p_grade and p.generation_id is not distinct from p_generation_id
  for update;
  if not found then
    insert into public.prices (item_type, item_ref, grade, generation_id, updated_by)
    values (p_item_type, p_item_ref, p_grade, p_generation_id, auth.uid())
    returning * into v_old;
  end if;

  update public.prices p set
    price = case when p_values ? 'price' then (p_values ->> 'price')::integer else p.price end,
    warranty_months = case when p_values ? 'warranty_months' then (p_values ->> 'warranty_months')::smallint else p.warranty_months end,
    available = case when p_values ? 'available' then (p_values ->> 'available')::boolean else p.available end,
    updated_at = now(),
    updated_by = auth.uid()
  where p.id = v_old.id
  returning * into v_new;

  foreach v_field in array array['price', 'warranty_months', 'available'] loop
    if (to_jsonb(v_old) -> v_field) is distinct from (to_jsonb(v_new) -> v_field) then
      insert into public.price_history (item_type, item_ref, grade, generation_id, field, old_value, new_value, source, batch_id, actor)
      values (p_item_type, p_item_ref, p_grade, p_generation_id, v_field, to_jsonb(v_old) -> v_field, to_jsonb(v_new) -> v_field,
        p_source, p_batch, auth.uid());
    end if;
  end loop;

  if p_values ? 'cost' then
    select c.cost into v_cost_old from public.price_costs c where c.price_id = v_new.id;
    v_cost_new := (p_values ->> 'cost')::integer;
    if v_cost_new is null then
      delete from public.price_costs where price_id = v_new.id;
    else
      insert into public.price_costs as c (price_id, cost, updated_by) values (v_new.id, v_cost_new, auth.uid())
      on conflict (price_id) do update set cost = excluded.cost, updated_at = now(), updated_by = excluded.updated_by;
    end if;
    if v_cost_old is distinct from v_cost_new then
      insert into public.price_history (item_type, item_ref, grade, generation_id, field, old_value, new_value, source, batch_id, actor)
      values (p_item_type, p_item_ref, p_grade, p_generation_id, 'cost', to_jsonb(v_cost_old), to_jsonb(v_cost_new), p_source, p_batch, auth.uid());
    end if;
  end if;

  if (to_jsonb(v_old) -> 'price') is distinct from (to_jsonb(v_new) -> 'price')
     or (to_jsonb(v_old) -> 'warranty_months') is distinct from (to_jsonb(v_new) -> 'warranty_months') then
    perform public._refresh_price_requests(p_item_type, p_item_ref, p_grade);
  end if;
  return v_new;
end
$$;

-- سعر واحد: p_values = {price?, warranty_months?, available?} — الموجود يُكتب وnull يمسح
create or replace function public.set_price(
  p_item_type text,
  p_item_ref text,
  p_grade text,
  p_generation_id text,
  p_values jsonb
) returns public.prices
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.prices;
begin
  if not public.has_permission('prices') then
    raise exception 'forbidden' using errcode = '42501', detail = 'prices';
  end if;
  v := public._set_price_row(p_item_type, p_item_ref, p_grade, p_generation_id, coalesce(p_values, '{}') - 'cost', 'manual', null);
  perform public.log_activity('price.set', 'prices', v.id::text, null, to_jsonb(v));
  return v;
end
$$;

-- سعر الشراء لصف سعر — للقائد وحده (null يمسح)
create or replace function public.set_cost(p_price_id uuid, p_cost integer) returns public.price_costs
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.prices;
  c public.price_costs;
begin
  if not public.has_permission('costs') then
    raise exception 'forbidden' using errcode = '42501', detail = 'costs';
  end if;
  select * into p from public.prices where id = p_price_id;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'price';
  end if;
  perform public._set_price_row(p.item_type, p.item_ref, p.grade, p.generation_id, jsonb_build_object('cost', p_cost), 'manual', null);
  select * into c from public.price_costs where price_id = p_price_id;
  perform public.log_activity('price.cost', 'prices', p_price_id::text, null, jsonb_build_object('cost_set', p_cost is not null));
  return c;
end
$$;

-- استيراد Excel دفعة واحدة: كل الصفوف أو لا شيء، وكل تغيير في السجل بمعرّف الدفعة
create or replace function public.apply_price_batch(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_batch uuid := gen_random_uuid();
  v_row jsonb;
  v_count integer := 0;
  v_changes integer;
begin
  if not (public.has_permission('prices') and public.has_permission('costs')) then
    raise exception 'forbidden' using errcode = '42501', detail = 'prices';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 20000 then
    raise exception 'invalid_rows' using errcode = '22023';
  end if;
  for v_row in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(v_row) <> 'object' then
      raise exception 'invalid_rows' using errcode = '22023';
    end if;
    perform public._set_price_row(
      v_row ->> 'item_type', v_row ->> 'item_ref', nullif(v_row ->> 'grade', ''), nullif(v_row ->> 'generation_id', ''),
      v_row - 'item_type' - 'item_ref' - 'grade' - 'generation_id', 'excel', v_batch
    );
    v_count := v_count + 1;
  end loop;
  select count(*) into v_changes from public.price_history where batch_id = v_batch;
  perform public.log_activity('price.batch', 'prices', v_batch::text, null,
    jsonb_build_object('rows', v_count, 'changes', v_changes));
  return jsonb_build_object('batch_id', v_batch, 'rows', v_count, 'changes', v_changes);
end
$$;

-- «طلب تسعير»: القائد يسعّر لهذه السيارة (generation) أو عاماً (general) فيُحفظ للمرات القادمة،
-- أو لهذا الطلب فقط (request). طلب تسعير الشحن يضع رسم الشحن للطلب.
create or replace function public.price_request_resolve(
  p_price_request uuid,
  p_price integer,
  p_scope text,
  p_warranty_months smallint default null
) returns public.price_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  pr public.price_requests;
  v public.resolved_price;
  v_values jsonb;
begin
  if not public.has_permission('prices') then
    raise exception 'forbidden' using errcode = '42501', detail = 'prices';
  end if;
  select * into pr from public.price_requests where id = p_price_request for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'price_request';
  end if;
  if pr.status <> 'open' then
    raise exception 'not_open' using detail = pr.status;
  end if;
  if p_price is null or p_price < 0 then
    raise exception 'invalid_price' using errcode = '22023';
  end if;
  if p_scope is null or p_scope not in ('generation', 'general', 'request') then
    raise exception 'invalid_scope' using errcode = '22023';
  end if;
  perform public._lock_request(pr.request_id);

  if pr.item_type = 'shipping' then
    if p_scope <> 'request' then
      raise exception 'invalid_scope' using errcode = '22023', detail = 'shipping';
    end if;
    update public.requests set
      shipping_fee = p_price,
      fee_basis = coalesce(fee_basis, '{}') || jsonb_build_object('status', 'quoted', 'quoted_fee', p_price)
    where id = pr.request_id;
  elsif p_scope = 'request' or pr.item_ref is null then
    update public.request_items set unit_price = p_price,
      warranty_months = coalesce(p_warranty_months, warranty_months)
    where id = pr.request_item_id and price_locked_at is null;
  else
    if p_scope = 'generation' and pr.generation_id is null then
      raise exception 'no_generation' using errcode = '22023';
    end if;
    v_values := jsonb_build_object('price', p_price);
    if p_warranty_months is not null then
      v_values := v_values || jsonb_build_object('warranty_months', p_warranty_months);
    end if;
    perform public._set_price_row(pr.item_type, pr.item_ref, pr.grade,
      case when p_scope = 'generation' then pr.generation_id end, v_values, 'price_request', null);
    v := public.resolve_price(pr.item_type, pr.item_ref, pr.grade, pr.generation_id);
    update public.request_items set unit_price = coalesce(v.price, p_price), warranty_months = v.warranty_months
    where id = pr.request_item_id and price_locked_at is null;
  end if;

  update public.price_requests set status = 'priced', priced_at = now(), priced_by = auth.uid(), priced_scope = p_scope
  where id = pr.id and status = 'open'
  returning * into pr;
  if not found then
    select * into pr from public.price_requests where id = p_price_request;
  end if;
  perform public._recalc_request(pr.request_id);
  perform public._request_event(pr.request_id, 'price', null, null,
    jsonb_build_object('price_request_id', pr.id, 'request_item_id', pr.request_item_id, 'scope', p_scope, 'item_type', pr.item_type), 'staff');
  perform public.log_activity('price_request.resolve', 'price_requests', pr.id::text, null,
    jsonb_build_object('price', p_price, 'scope', p_scope));
  return pr;
end
$$;

-- ===================================================================================
-- الخصم: المشرف يطلب، والقائد يقبل أو يرفض (القرار 4)
-- ===================================================================================

create or replace function public.request_discount(
  p_request uuid,
  p_amount integer default null,
  p_percent smallint default null,
  p_reason text default null
) returns public.discount_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  d public.discount_requests;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.stage in ('delivered', 'cancelled') or r.payment_status not in ('unpaid', 'expired') then
    raise exception 'stage_mismatch' using detail = r.stage || '/' || r.payment_status;
  end if;
  if (p_amount is null) = (p_percent is null) then
    raise exception 'amount_or_percent' using errcode = '22023';
  end if;
  insert into public.discount_requests (request_id, amount, percent, reason, requested_by)
  values (r.id, p_amount, p_percent, btrim(coalesce(p_reason, '')), auth.uid())
  returning * into d;
  perform public._request_event(r.id, 'discount', null, null,
    jsonb_build_object('discount_request_id', d.id, 'amount', p_amount, 'percent', p_percent), 'staff');
  perform public.log_activity('discount.request', 'discount_requests', d.id::text, null, to_jsonb(d));
  return d;
end
$$;

create or replace function public.decide_discount(p_discount uuid, p_approve boolean, p_note text default null)
returns public.discount_requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.discount_requests;
  r public.requests;
  v_amount integer;
begin
  if not public.is_leader() then
    raise exception 'forbidden' using errcode = '42501', detail = 'leader';
  end if;
  select * into d from public.discount_requests where id = p_discount for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'discount_request';
  end if;
  if d.status <> 'open' then
    raise exception 'not_open' using detail = d.status;
  end if;
  r := public._lock_request(d.request_id);
  if p_approve then
    if r.stage in ('delivered', 'cancelled') or r.payment_status not in ('unpaid', 'expired') then
      raise exception 'stage_mismatch' using detail = r.stage || '/' || r.payment_status;
    end if;
    v_amount := coalesce(d.amount, round(coalesce(r.items_subtotal, 0)::numeric * d.percent / 100)::integer);
    update public.requests set discount_amount = coalesce(discount_amount, 0) + v_amount where id = r.id;
    perform public._recalc_request(r.id);
    -- طلب معتمد لم يُدفع: المبلغ المطلوب يتبع الإجمالي الجديد
    update public.requests set amount = case payment_type
        when 'deposit' then round(total::numeric * deposit_percent / 100)::integer
        else total
      end
    where id = r.id and stage = 'confirmed' and total is not null;
  end if;
  update public.discount_requests set
    status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = auth.uid(), decided_at = now(), decision_note = nullif(btrim(p_note), '')
  where id = d.id returning * into d;
  perform public._request_event(d.request_id, 'discount', null, null,
    jsonb_build_object('discount_request_id', d.id, 'status', d.status, 'amount', v_amount), 'staff');
  perform public.log_activity('discount.decide', 'discount_requests', d.id::text, null, to_jsonb(d));
  return d;
end
$$;

-- ===================================================================================
-- بنود الإصلاح بعد الفحص، والحظر، والطلب المفقود
-- ===================================================================================

-- بعد الفحص تُضاف بنود الإصلاح من قائمة الأسعار نفسها (قطع وشغل يد)، وما لا سعر له طلب تسعير
create or replace function public.add_request_items(p_request uuid, p_items jsonb) returns setof public.request_items
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_item jsonb;
  v_type text;
  v_ref text;
  v_grade text;
  v_qty integer;
  v_label text;
  v_price public.resolved_price;
  v_sort smallint;
  v_row public.request_items;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  r := public._lock_request(p_request);
  if r.stage in ('shipped', 'delivered', 'cancelled') then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  select coalesce(max(sort), 0) into v_sort from public.request_items where request_id = r.id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_type := v_item ->> 'item_type';
    v_ref := nullif(v_item ->> 'item_ref', '');
    v_grade := nullif(v_item ->> 'grade', '');
    v_qty := coalesce((v_item ->> 'quantity')::integer, 1);
    if v_type not in ('part', 'labor') or v_ref is null or v_qty < 1 or v_qty > 20 then
      raise exception 'invalid_items' using errcode = '22023';
    end if;
    perform public._validate_price_key(v_type, v_ref, case when v_type = 'part' then v_grade end, r.vehicle_generation_id);
    if v_type = 'part' then
      select t.name into v_label from public.part_types t where t.key = v_ref;
    elsif v_ref = 'other' then
      v_label := coalesce(nullif(btrim(v_item ->> 'label'), ''), 'other');
    else
      select s.name into v_label from public.services s where s.slug = v_ref;
    end if;
    v_price := public.resolve_price(v_type, v_ref, case when v_type = 'part' then v_grade end, r.vehicle_generation_id);
    v_sort := v_sort + 1;
    insert into public.request_items (request_id, sort, item_type, item_ref, label, grade, quantity, vehicle, unit_price,
      warranty_months, price_locked_at)
    values (r.id, v_sort, v_type, v_ref, v_label, case when v_type = 'part' then v_grade end, v_qty,
      case when r.vehicle_slug is not null or r.vehicle_label <> '' then jsonb_build_object(
        'vehicle_slug', r.vehicle_slug, 'generation_id', r.vehicle_generation_id, 'label', r.vehicle_label) end,
      v_price.price, v_price.warranty_months,
      case when v_price.price is not null and r.stage not in ('requested', 'awaiting_data') then now() end)
    returning * into v_row;
    if v_price.price is null then
      insert into public.price_requests (request_id, request_item_id, item_type, item_ref, grade, generation_id)
      values (r.id, v_row.id, v_type, v_ref, v_row.grade, r.vehicle_generation_id);
    end if;
    return next v_row;
  end loop;
  perform public._recalc_request(r.id);
  perform public._request_event(r.id, 'edit', null, null, jsonb_build_object('added_items', jsonb_array_length(p_items)), 'staff');
  perform public.log_activity('request.add_items', 'requests', r.id::text, null, p_items);
end
$$;

create or replace function public.set_customer_blocked(p_customer uuid, p_blocked boolean, p_reason text default null)
returns public.customers
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old public.customers;
  v public.customers;
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  select * into v_old from public.customers where id = p_customer for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'customer';
  end if;
  update public.customers set blocked = p_blocked, blocked_reason = case when p_blocked then nullif(btrim(p_reason), '') end
  where id = p_customer returning * into v;
  perform public.log_activity('customer.block', 'customers', p_customer::text,
    jsonb_build_object('blocked', v_old.blocked), jsonb_build_object('blocked', v.blocked, 'reason', v.blocked_reason));
  return v;
end
$$;

-- الطلب المفقود من الموقع (بحث بلا نتيجة، أو قطعة غير متوفرة) — للزائر والعميل بحد محاولات
create or replace function public.log_demand_gap(p_entry jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_reason text := coalesce(p_entry ->> 'reason', 'no_result');
begin
  if jsonb_typeof(p_entry) <> 'object' then
    raise exception 'invalid_entry' using errcode = '22023';
  end if;
  if not public.hit_rate_limit('demand_gap:' || coalesce(auth.uid()::text, 'anon'), 60,
       case when auth.uid() is null then 300 else 30 end) then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  if v_reason not in ('no_result', 'unavailable', 'removed_item', 'out_of_scope', 'other') then
    v_reason := 'other';
  end if;
  insert into public.demand_gap (oem_number, part_name, make, model, year, city_name, search_text, reason, customer_id, vehicle, query)
  values (
    left(coalesce(p_entry ->> 'oem_number', ''), 60),
    left(coalesce(p_entry ->> 'part_name', ''), 120),
    left(coalesce(p_entry ->> 'make', ''), 60),
    left(coalesce(p_entry ->> 'model', ''), 60),
    case when coalesce(p_entry ->> 'year', '') ~ '^\d{4}$' then (p_entry ->> 'year')::smallint end,
    left(coalesce(p_entry ->> 'city_name', ''), 60),
    left(p_entry ->> 'search_text', 300),
    v_reason,
    case when exists (select 1 from public.customers c where c.id = auth.uid()) then auth.uid() end,
    case when jsonb_typeof(p_entry -> 'vehicle') = 'object' then p_entry -> 'vehicle' end,
    left(p_entry ->> 'query', 300)
  );
end
$$;
