-- دوال الأعمال (2): الشحنة اليدوية وأحداثها، و«وصلت سليمة؟»، وتفعيل المدن، وصفحات الرمز العامة
-- (الوثيقة والفاتورة والتقييم)، والتقييم والإرجاع، ودخول الموظفين وجلساتهم.

-- ===================================================================================
-- الشحن (§5.5، ومواصفة الشحن 6.2 و7.2 مع الملحقين)
-- ===================================================================================

-- انتقالات الشحنة المسموحة (الخطة §7). الحالة نفسها مسموحة (حدث بموقع جديد بلا تغيير)
create or replace function public.shipment_transition_ok(p_from text, p_to text) returns boolean
language sql immutable as $$
  select p_from = p_to or (p_from, p_to) in (
    ('created', 'picked_up'), ('created', 'in_transit'), ('created', 'failed'), ('created', 'lost'),
    ('picked_up', 'in_transit'), ('picked_up', 'out_for_delivery'), ('picked_up', 'failed'), ('picked_up', 'lost'),
    ('in_transit', 'out_for_delivery'), ('in_transit', 'at_pickup_point'), ('in_transit', 'failed'),
    ('in_transit', 'returned'), ('in_transit', 'lost'),
    ('out_for_delivery', 'delivered'), ('out_for_delivery', 'failed'), ('out_for_delivery', 'at_pickup_point'),
    ('at_pickup_point', 'delivered'), ('at_pickup_point', 'returned'),
    ('failed', 'out_for_delivery'), ('failed', 'in_transit'), ('failed', 'returned')
  )
$$;

-- «أنشئ الشحنة» يدوياً: لا تُحفظ بلا الصور الثلاث والوزن لكل كرتون
-- p_shipment: {kind, origin_id, carrier_id | carrier_name, lane, tracking_number, tracking_url, transport_doc_no,
--   freight_office, declared_value, expected_at, label_url,
--   packages: [{box_label, length_cm, width_cm, height_cm, weight_g, photo_part_media_id, photo_inside_media_id,
--               photo_closed_media_id}],
--   items: [{request_item_id, quantity, package_index}]}
create or replace function public.create_shipment(p_request uuid, p_shipment jsonb) returns public.shipments
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_kind text := coalesce(nullif(p_shipment ->> 'kind', ''), 'customer');
  v_origin text := nullif(p_shipment ->> 'origin_id', '');
  v_carrier text := nullif(p_shipment ->> 'carrier_id', '');
  v_carrier_name text := nullif(btrim(p_shipment ->> 'carrier_name'), '');
  v_lane text := coalesce(nullif(p_shipment ->> 'lane', ''), 'parcel');
  v_tracking text := nullif(btrim(p_shipment ->> 'tracking_number'), '');
  v_doc text := nullif(btrim(p_shipment ->> 'transport_doc_no'), '');
  v_packages jsonb := coalesce(p_shipment -> 'packages', '[]');
  v_items jsonb := coalesce(p_shipment -> 'items', '[]');
  v_pkg jsonb;
  v_pkg_ids uuid[] := '{}';
  v_pkg_id uuid;
  v_item jsonb;
  v_divisor numeric := coalesce(public.setting_num('volumetric_divisor'), 5000);
  v_charge_g integer := 0;
  v_ship public.shipments;
  v_photo text;
begin
  if not public.has_permission('ship') then
    raise exception 'forbidden' using errcode = '42501', detail = 'ship';
  end if;
  if v_kind not in ('customer', 'restock', 'order_supply', 'return', 'reship') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_kind in ('customer', 'order_supply', 'reship') or p_request is not null then
    r := public._lock_request(p_request);
  end if;
  if v_kind in ('customer', 'reship') then
    if r.kind <> 'part' or r.fulfillment is distinct from 'ship' then
      raise exception 'not_delivery';
    end if;
    if v_kind = 'customer' and r.stage not in ('paid', 'prep') then
      raise exception 'stage_mismatch' using detail = r.stage;
    end if;
    if v_kind = 'customer' and exists (select 1 from public.shipments s where s.request_id = r.id and s.kind = 'customer') then
      raise exception 'shipment_exists';
    end if;
    v_origin := coalesce(v_origin, r.origin_id);
    if v_origin is distinct from r.origin_id then
      raise exception 'origin_mismatch' using errcode = '22023';
    end if;
  end if;
  if v_origin is null or not exists (select 1 from public.origins o where o.id = v_origin) then
    raise exception 'origin_required' using errcode = '22023';
  end if;
  if v_carrier is not null and not exists (select 1 from public.carriers c where c.id = v_carrier) then
    raise exception 'unknown_carrier' using errcode = '22023';
  end if;
  if v_carrier is null and v_carrier_name is null then
    raise exception 'carrier_required' using errcode = '22023';
  end if;
  if v_lane not in ('parcel', 'freight') then
    raise exception 'invalid_lane' using errcode = '22023';
  end if;
  if v_tracking is null and v_doc is null then
    raise exception 'tracking_required' using errcode = '22023';
  end if;
  if jsonb_typeof(v_packages) <> 'array' or jsonb_array_length(v_packages) = 0 or jsonb_array_length(v_packages) > 20 then
    raise exception 'packages_required' using errcode = '22023';
  end if;

  -- الكراتين: الوزن والصور الثلاث شرط (الملحق أ 6.2 و10.4)
  for v_pkg in select value from jsonb_array_elements(v_packages) loop
    if coalesce(v_pkg ->> 'weight_g', '') !~ '^[0-9]+$' or (v_pkg ->> 'weight_g')::integer <= 0 then
      raise exception 'package_weight_required' using errcode = '22023';
    end if;
    foreach v_photo in array array['photo_part_media_id', 'photo_inside_media_id', 'photo_closed_media_id'] loop
      if nullif(v_pkg ->> v_photo, '') is null
         or not exists (select 1 from public.media m where m.id = (v_pkg ->> v_photo)::uuid) then
        raise exception 'package_photos_required' using errcode = '22023', detail = v_photo;
      end if;
    end loop;
    v_charge_g := v_charge_g + greatest(
      (v_pkg ->> 'weight_g')::integer,
      case when v_pkg ->> 'length_cm' is not null and v_pkg ->> 'width_cm' is not null and v_pkg ->> 'height_cm' is not null
        then ceil((v_pkg ->> 'length_cm')::numeric * (v_pkg ->> 'width_cm')::numeric * (v_pkg ->> 'height_cm')::numeric / v_divisor * 1000)::integer
        else 0 end
    );
  end loop;

  insert into public.shipments (
    request_id, kind, origin_id, carrier_id, carrier_name, lane, status, tracking_number, tracking_url, label_url,
    transport_doc_no, freight_office, declared_value, chargeable_weight_g, expected_at, created_by
  ) values (
    case when v_kind in ('restock') then null else p_request end,
    v_kind, v_origin, v_carrier, coalesce(v_carrier_name, (select c.name from public.carriers c where c.id = v_carrier)),
    v_lane, 'created', v_tracking, nullif(btrim(p_shipment ->> 'tracking_url'), ''), nullif(btrim(p_shipment ->> 'label_url'), ''),
    v_doc, nullif(btrim(p_shipment ->> 'freight_office'), ''), nullif(p_shipment ->> 'declared_value', '')::integer,
    v_charge_g, nullif(p_shipment ->> 'expected_at', '')::timestamptz, auth.uid()
  ) returning * into v_ship;

  for v_pkg in select value from jsonb_array_elements(v_packages) loop
    insert into public.shipment_packages (shipment_id, box_label, length_cm, width_cm, height_cm, weight_g,
      photo_part_media_id, photo_inside_media_id, photo_closed_media_id)
    values (v_ship.id, nullif(btrim(v_pkg ->> 'box_label'), ''), nullif(v_pkg ->> 'length_cm', '')::numeric,
      nullif(v_pkg ->> 'width_cm', '')::numeric, nullif(v_pkg ->> 'height_cm', '')::numeric, (v_pkg ->> 'weight_g')::integer,
      (v_pkg ->> 'photo_part_media_id')::uuid, (v_pkg ->> 'photo_inside_media_id')::uuid, (v_pkg ->> 'photo_closed_media_id')::uuid)
    returning id into v_pkg_id;
    v_pkg_ids := v_pkg_ids || v_pkg_id;
  end loop;

  if jsonb_typeof(v_items) = 'array' and jsonb_array_length(v_items) > 0 then
    for v_item in select value from jsonb_array_elements(v_items) loop
      if not exists (
        select 1 from public.request_items i where i.id = (v_item ->> 'request_item_id')::uuid and i.request_id = p_request
      ) then
        raise exception 'invalid_items' using errcode = '22023';
      end if;
      insert into public.shipment_items (shipment_id, request_item_id, package_id, quantity)
      values (v_ship.id, (v_item ->> 'request_item_id')::uuid,
        case when v_item ->> 'package_index' ~ '^[0-9]+$' then v_pkg_ids[(v_item ->> 'package_index')::integer + 1] end,
        coalesce((v_item ->> 'quantity')::smallint, 1));
    end loop;
  elsif p_request is not null and v_kind in ('customer', 'reship', 'order_supply') then
    insert into public.shipment_items (shipment_id, request_item_id, package_id, quantity)
    select v_ship.id, i.id, v_pkg_ids[1], i.quantity
    from public.request_items i where i.request_id = p_request and i.status = 'active' and i.item_type = 'part';
  end if;

  if p_request is not null then
    perform public._request_event(p_request, 'shipment', null, null,
      jsonb_build_object('shipment_id', v_ship.id, 'kind', v_kind, 'tracking_number', v_tracking, 'carrier', v_ship.carrier_name), 'staff');
  end if;
  return v_ship;
end
$$;

-- حدث شحنة — نسخة applyShipmentEvent في src/lib/domain/transitions.ts: الحدث الأقدم من وقت الحالة الحالية
-- (status_at) يُحفظ late ولا يغيّرها، والحالة غير المعروفة تُحفظ خاماً وتنبّه، والحالة نفسها لا تغيّر شيئاً.
-- الانتقال غير المسموح أو من حالة نهائية: يدوياً (manual) يُرفض، ومن الناقل (webhook وpoll) يُحفظ وينبّه.
-- p_force للقائد: تغيير يدوي ولو من حالة نهائية. استلام الناقل ينقل الطلب إلى «مع شركة الشحن» بشروطه
-- (مدفوع ومطابق وله شحنة وتوصيل)، والتسليم إلى «تم التسليم».
create or replace function public.record_shipment_event(
  p_shipment uuid,
  p_status text,
  p_at timestamptz,
  p_raw_status text default null,
  p_location text default null,
  p_source text default 'manual',
  p_external_event_id text default null,
  p_force boolean default false
) returns public.shipment_events
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.shipments;
  r public.requests;
  t public.stage_transitions;
  v_event public.shipment_events;
  v_late boolean;
  v_alert text;
  v_change boolean := false;
  v_known boolean := p_status in (
    'created', 'picked_up', 'in_transit', 'out_for_delivery', 'at_pickup_point', 'delivered', 'failed', 'returned', 'lost'
  );
begin
  if not public.has_permission('ship') then
    raise exception 'forbidden' using errcode = '42501', detail = 'ship';
  end if;
  if coalesce(p_force, false) and not public.is_leader() then
    raise exception 'forbidden' using errcode = '42501', detail = 'leader';
  end if;
  if p_at is null then
    raise exception 'event_time_required' using errcode = '22023';
  end if;
  if p_source is null or p_source not in ('webhook', 'poll', 'manual') then
    raise exception 'invalid_source' using errcode = '22023';
  end if;
  select * into s from public.shipments where id = p_shipment for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'shipment';
  end if;
  if p_external_event_id is not null then
    select * into v_event from public.shipment_events where external_event_id = p_external_event_id;
    if found then
      return v_event;
    end if;
  end if;

  v_late := s.status_at is not null and p_at < s.status_at;
  if not v_known then
    v_alert := 'unknown_status';
  elsif v_late or p_status = s.status then
    v_alert := null;
  elsif not coalesce(p_force, false) and s.status in ('delivered', 'returned', 'lost') then
    v_alert := 'final';
  elsif not coalesce(p_force, false) and not public.shipment_transition_ok(s.status, p_status) then
    v_alert := 'not_allowed';
  else
    v_change := true;
  end if;
  if p_source = 'manual' and v_alert in ('final', 'not_allowed') then
    raise exception '%', case v_alert when 'final' then 'shipment_final' else 'shipment_transition_not_allowed' end
      using detail = s.status || '->' || p_status;
  end if;

  insert into public.shipment_events (shipment_id, at, raw_status, status, location, source, external_event_id, late, actor)
  values (s.id, p_at, coalesce(p_raw_status, p_status), case when v_known then p_status end, p_location, p_source,
    p_external_event_id, v_late, auth.uid())
  returning * into v_event;

  if s.request_id is not null then
    select * into r from public.requests where id = s.request_id for update;
  end if;

  if v_change then
    update public.shipments set
      status = p_status,
      status_at = p_at,
      picked_up_at = case when p_status in ('picked_up', 'in_transit', 'out_for_delivery', 'at_pickup_point', 'delivered')
        then coalesce(picked_up_at, p_at) else picked_up_at end,
      delivered_at = case when p_status = 'delivered' then p_at else delivered_at end,
      last_checked_at = now()
    where id = s.id;

    if r.id is not null and s.kind in ('customer', 'reship') then
      if p_status in ('picked_up', 'in_transit', 'out_for_delivery', 'at_pickup_point', 'delivered') and r.stage = 'prep' then
        t := public._transition_row(r.kind, 'prep', 'shipped', 'ship');
        if t.id is null then
          raise exception 'no_rule' using detail = 'prep->shipped';
        end if;
        perform public._require_conditions(r, t.requires);
        r := public._enter_stage(r.id, 'shipped', null, 'staff', jsonb_build_object('shipment_id', s.id));
      end if;
      if p_status = 'delivered' and r.stage = 'shipped' then
        t := public._transition_row(r.kind, 'shipped', 'delivered', 'ship');
        if t.id is not null then
          perform public._require_conditions(r, t.requires);
          r := public._enter_stage(r.id, 'delivered', null, 'staff', jsonb_build_object('shipment_id', s.id));
        end if;
      end if;
      if p_status in ('failed', 'returned', 'lost') then
        update public.requests set needs_attention = 'shipment_' || p_status where id = r.id;
      end if;
    end if;
  else
    update public.shipments set last_checked_at = now() where id = s.id;
    if r.id is not null and v_alert is not null then
      update public.requests set needs_attention = 'shipment_' || v_alert where id = r.id;
    end if;
  end if;

  if r.id is not null then
    perform public._request_event(r.id, 'shipment', null, null,
      jsonb_build_object('shipment_id', s.id, 'status', p_status, 'raw_status', p_raw_status, 'at', p_at,
        'location', p_location, 'alert', v_alert, 'changed', v_change),
      'staff', v_late);
  end if;
  return v_event;
end
$$;

-- «وصلت سليمة؟» (الملحق ب 5.4): الناقص أو التالف يفتح «تحتاج تدخل» ولا يُغلق الطلب
create or replace function public.arrival_check(
  p_request uuid,
  p_cartons_received integer,
  p_ok boolean,
  p_note text default null
) returns public.arrival_checks
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_expected integer;
  v_row public.arrival_checks;
  v_actor text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;
  r := public._lock_request(p_request);
  if r.customer_id = auth.uid() then
    v_actor := 'customer';
  elsif public.has_permission('ship') then
    v_actor := 'staff';
  else
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  if r.fulfillment is distinct from 'ship' or r.stage not in ('shipped', 'delivered') then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if p_cartons_received is null or p_cartons_received < 0 or p_cartons_received > 100 or p_ok is null then
    raise exception 'invalid_check' using errcode = '22023';
  end if;
  select count(*) into v_expected
  from public.shipment_packages p
  join public.shipments s on s.id = p.shipment_id
  where s.request_id = r.id and s.kind in ('customer', 'reship');
  insert into public.arrival_checks (request_id, cartons_received, cartons_expected, ok, note, actor_type)
  values (r.id, p_cartons_received, v_expected, p_ok, nullif(btrim(p_note), ''), v_actor)
  returning * into v_row;
  if p_cartons_received < v_expected or not p_ok then
    update public.requests set needs_attention = case when not p_ok then 'arrival_damaged' else 'arrival_incomplete' end
    where id = r.id;
  end if;
  perform public._request_event(r.id, 'shipment', null, null,
    jsonb_build_object('arrival_check_id', v_row.id, 'received', p_cartons_received, 'expected', v_expected, 'ok', p_ok), v_actor);
  return v_row;
end
$$;

-- تفعيل المدينة للتوصيل: يرفض بلا منطقة رسوم ورمز ناقل وموعد استلام (محفّز cities_guard)
create or replace function public.set_city_active(p_city text, p_active boolean) returns public.cities
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c public.cities;
begin
  if not public.has_permission('fees') then
    raise exception 'forbidden' using errcode = '42501', detail = 'fees';
  end if;
  update public.cities set active = p_active where id = p_city returning * into c;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'city';
  end if;
  return c;
end
$$;

-- ===================================================================================
-- صفحات الرمز العامة: حقول المستند فقط، والجوال مموّه
-- ===================================================================================

create or replace function public.token_document(p_token text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', d.id, 'token', d.token, 'number', d.number, 'issued_at', d.issued_at, 'sample', d.sample, 'status', d.status,
    'customer_phone_masked', public.mask_phone(d.customer_phone),
    'vehicle', d.vehicle, 'services', to_jsonb(d.services), 'parts', d.parts,
    'electrical_readings', d.electrical_readings, 'alignment_readings', d.alignment_readings,
    'photos', d.photos, 'warranty_items', d.warranty_items
  )
  from public.maintenance_documents d
  where d.token = p_token and length(p_token) between 1 and 200
$$;

create or replace function public.token_invoice(p_token text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', i.id, 'number', i.number, 'kind', i.kind, 'type', i.type, 'is_trial', i.is_trial, 'issued_at', i.issued_at,
    'lines', i.lines, 'subtotal', i.subtotal, 'vat_amount', i.vat_amount, 'total', i.total,
    'seller', i.seller, 'buyer', i.buyer, 'qr_payload', i.qr_payload,
    'request_code', r.code,
    'original_number', o.number,
    'credited', exists (select 1 from public.invoices c where c.original_invoice_id = i.id)
  )
  from public.invoices i
  join public.requests r on r.id = i.request_id
  left join public.invoices o on o.id = i.original_invoice_id
  where i.token = p_token and length(p_token) between 20 and 200
$$;

create or replace function public.token_review(p_token text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'request_code', r.code,
    'kind', r.kind,
    'fulfillment', r.fulfillment,
    'items', coalesce((
      select jsonb_agg(i.label order by i.sort) from public.request_items i where i.request_id = r.id and i.status = 'active'
    ), '[]'),
    'used', v.used_at is not null
  )
  from public.reviews v
  join public.requests r on r.id = v.request_id
  where v.token = p_token and length(p_token) between 20 and 200
$$;

-- التقييم لمرة واحدة: {part_rating, packing_rating, delivery_rating, matched, comment, photo_media_id, show_name}
create or replace function public.submit_review(p_token text, p_review jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_rating text;
begin
  if jsonb_typeof(p_review) <> 'object' then
    raise exception 'invalid_review' using errcode = '22023';
  end if;
  foreach v_rating in array array['part_rating', 'packing_rating', 'delivery_rating'] loop
    if p_review ? v_rating and p_review -> v_rating <> 'null'::jsonb
       and coalesce(p_review ->> v_rating, '') !~ '^[1-5]$' then
      raise exception 'invalid_rating' using errcode = '22023', detail = v_rating;
    end if;
  end loop;
  if coalesce(p_review ->> 'part_rating', '') !~ '^[1-5]$' then
    raise exception 'invalid_rating' using errcode = '22023', detail = 'part_rating';
  end if;
  if length(coalesce(p_review ->> 'comment', '')) > 1000 then
    raise exception 'invalid_review' using errcode = '22023', detail = 'comment';
  end if;
  if nullif(p_review ->> 'photo_media_id', '') is not null
     and not exists (select 1 from public.media m where m.id = (p_review ->> 'photo_media_id')::uuid) then
    raise exception 'unknown_media' using errcode = '22023';
  end if;
  update public.reviews set
    used_at = now(),
    part_rating = (p_review ->> 'part_rating')::smallint,
    packing_rating = nullif(p_review ->> 'packing_rating', '')::smallint,
    delivery_rating = nullif(p_review ->> 'delivery_rating', '')::smallint,
    matched = case when p_review -> 'matched' in ('true'::jsonb, 'false'::jsonb) then (p_review ->> 'matched')::boolean end,
    comment = nullif(btrim(p_review ->> 'comment'), ''),
    photo_media_id = nullif(p_review ->> 'photo_media_id', '')::uuid,
    show_name = coalesce((p_review ->> 'show_name')::boolean, false),
    status = 'pending'
  where token = p_token and used_at is null
  returning id into v_id;
  if v_id is null then
    raise exception 'review_unavailable';
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- الإرجاع وبلاغ التلف (البند 5.7 مع الملحقين): العدول خلال مدة الإرجاع من التسليم، والسبب اختياري فيه،
-- والقطعة الكهربائية المركّبة عندنا تُرجع للعيب بالضمان فقط. إيصال فوري برقمه.
-- p_return: {type, reason, items: [{request_item_id, quantity}], photos: [media_id]}
create or replace function public.submit_return(p_request uuid, p_return jsonb) returns public.returns
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_type text := p_return ->> 'type';
  v_items jsonb := coalesce(p_return -> 'items', '[]');
  v_photos uuid[];
  v_item jsonb;
  v_days numeric := coalesce(public.setting_num('return_days'), 7);
  v_row public.returns;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;
  r := public._lock_request(p_request);
  if r.customer_id <> auth.uid() then
    raise exception 'not_found' using errcode = 'PT404', detail = 'request';
  end if;
  if not public.hit_rate_limit('submit_return:' || auth.uid()::text, 3600, 10) then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  if v_type is null or v_type not in ('withdrawal', 'our_error', 'transit_damage', 'warranty') then
    raise exception 'invalid_type' using errcode = '22023';
  end if;
  if r.stage <> 'delivered' or r.delivered_at is null then
    raise exception 'stage_mismatch' using detail = r.stage;
  end if;
  if v_type = 'withdrawal' and now() > r.delivered_at + make_interval(days => v_days::integer) then
    raise exception 'return_window_closed';
  end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'items_required' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(v_items) loop
    if not exists (
      select 1 from public.request_items i
      where i.id = (v_item ->> 'request_item_id')::uuid and i.request_id = r.id and i.status = 'active'
        and i.quantity >= coalesce((v_item ->> 'quantity')::integer, 1) and coalesce((v_item ->> 'quantity')::integer, 1) > 0
    ) then
      raise exception 'invalid_items' using errcode = '22023';
    end if;
  end loop;
  if v_type = 'withdrawal' and r.fulfillment = 'fit' and exists (
    select 1 from jsonb_array_elements(v_items) as x
    join public.request_items i on i.id = (x ->> 'request_item_id')::uuid
    join public.part_types t on t.key = i.item_ref
    where i.item_type = 'part' and t.system = 'electrical'
  ) then
    raise exception 'installed_electrical_warranty_only';
  end if;
  select coalesce(array_agg(x::uuid), '{}') into v_photos
  from jsonb_array_elements_text(coalesce(p_return -> 'photos', '[]')) as x;
  if exists (
    select 1 from unnest(v_photos) as p(id)
    where not exists (select 1 from public.media m where m.id = p.id and m.uploaded_by = auth.uid())
  ) then
    raise exception 'unknown_media' using errcode = '22023';
  end if;
  if v_type = 'transit_damage' and coalesce(array_length(v_photos, 1), 0) = 0 then
    raise exception 'photos_required' using errcode = '22023';
  end if;
  insert into public.returns (request_id, type, reason, items, photos, receipt_number)
  values (r.id, v_type, nullif(btrim(p_return ->> 'reason'), ''), v_items, v_photos,
    'TD-R-' || lpad(public.next_counter('return_receipt')::text, 5, '0'))
  returning * into v_row;
  update public.requests set needs_attention = 'return_' || v_type where id = r.id;
  perform public._request_event(r.id, 'edit', null, null,
    jsonb_build_object('return_id', v_row.id, 'type', v_type, 'receipt_number', v_row.receipt_number), 'customer');
  return v_row;
end
$$;

-- ===================================================================================
-- دخول الموظفين وجلساتهم (§3 «الدخول» و§5.9)
-- ===================================================================================

-- محاولة فاشلة باسم المستخدم (قبل الجلسة): بعد 5 محاولات قفل مؤقت 15 دقيقة. لا تكشف وجود الاسم
create or replace function public.staff_login_failed(p_username text, p_user_agent text default null, p_ip text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.staff;
  v_name text := lower(btrim(coalesce(p_username, '')));
begin
  if not public.hit_rate_limit('staff_login_failed:' || left(v_name, 40), 60, 30) then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;
  select * into s from public.staff where username = v_name for update;
  if found then
    update public.staff set
      failed_attempts = case when locked_until is not null and locked_until <= now() then 1 else failed_attempts + 1 end,
      locked_until = case
        when (case when locked_until is not null and locked_until <= now() then 1 else failed_attempts + 1 end) >= 5
          then now() + interval '15 minutes'
        when locked_until is not null and locked_until <= now() then null
        else locked_until
      end
    where id = s.id returning * into s;
  end if;
  insert into public.staff_logins (staff_id, username, user_agent, ip, success)
  values (s.id, left(v_name, 40), left(p_user_agent, 300), left(p_ip, 60), false);
  return jsonb_build_object('locked_until', case when s.locked_until > now() then s.locked_until end);
end
$$;

-- هل الحساب مقفول مؤقتاً — نموذج الدخول يسأل قبل المحاولة
create or replace function public.staff_login_status(p_username text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('locked_until', (
    select case when s.locked_until > now() then s.locked_until end
    from public.staff s where s.username = lower(btrim(coalesce(p_username, '')))
  ))
$$;

-- بعد نجاح كلمة المرور بجلسة الموظف نفسه: يرفض المقفول والمعطّل، ويصفّر المحاولات ويسجّل الدخول
create or replace function public.staff_login_succeeded(p_user_agent text default null, p_ip text default null)
returns public.staff
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.staff;
begin
  select * into s from public.staff where id = auth.uid() for update;
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not s.active then
    raise exception 'account_inactive' using errcode = '42501';
  end if;
  if s.locked_until is not null and s.locked_until > now() then
    raise exception 'account_locked' using errcode = '42501', detail = s.locked_until::text;
  end if;
  update public.staff set failed_attempts = 0, locked_until = null, last_login_at = now()
  where id = s.id returning * into s;
  insert into public.staff_logins (staff_id, username, user_agent, ip, success)
  values (s.id, s.username, left(p_user_agent, 300), left(p_ip, 60), true);
  return s;
end
$$;

-- أول دخول: بعد تغيير كلمة المرور في Supabase Auth
create or replace function public.staff_mark_password_changed() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.staff set must_change_password = false where id = auth.uid() and active;
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end
$$;

-- «أخرجه من كل الأجهزة»: الجلسات الصادرة قبل الآن لا تصل لشيء (is_staff)، وتُحذف جلساته من auth
create or replace function public.staff_revoke_sessions(p_staff uuid) returns public.staff
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.staff;
begin
  if not public.has_permission('users') then
    raise exception 'forbidden' using errcode = '42501', detail = 'users';
  end if;
  update public.staff set sessions_revoked_at = now() where id = p_staff returning * into s;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'staff';
  end if;
  begin
    delete from auth.sessions where user_id = p_staff;
  exception when insufficient_privilege or undefined_table then
    -- يكفي sessions_revoked_at، والمفتاح السري يكمل من خادم اللوحة
    null;
  end;
  return s;
end
$$;

-- الجلسات: مرات الدخول بالوقت والجهاز، والجلسات المفتوحة إن أمكنت قراءتها
create or replace function public.staff_sessions(p_staff uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_logins jsonb;
  v_sessions jsonb := '[]';
begin
  if not public.has_permission('users') then
    raise exception 'forbidden' using errcode = '42501', detail = 'users';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'user_agent', l.user_agent, 'ip', l.ip, 'success', l.success)
      order by l.at desc), '[]')
    into v_logins
  from (select * from public.staff_logins where staff_id = p_staff order by at desc limit 100) as l;
  begin
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'created_at', x.created_at, 'updated_at', x.updated_at, 'aal', x.aal,
        'user_agent', x.user_agent, 'ip', host(x.ip)) order by x.created_at desc), '[]')
      into v_sessions
    from auth.sessions x
    where x.user_id = p_staff
      and x.created_at > coalesce((select st.sessions_revoked_at from public.staff st where st.id = p_staff), '-infinity');
  exception when insufficient_privilege or undefined_table or undefined_column then
    v_sessions := null;
  end;
  return jsonb_build_object('logins', v_logins, 'sessions', v_sessions);
end
$$;
