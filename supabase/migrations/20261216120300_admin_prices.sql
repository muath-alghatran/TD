-- لوحة التحكم: الأسعار للقائد وحده (docs/brief-v3.0.md §5.4، والقرارات 3 و5 و6 و13).
-- ثلاث دوال فوق ما في 20261216100600_functions_orders.sql، وكلها تكتب عبر _set_price_row فيُسجَّل كل
-- تغيير في price_history بالقديم والجديد والفاعل والوقت:
--   - set_model_price: «طبّق على كل أجيال الموديل» — السعر نفسه لكل أجيال موديل واحد، دفعة واحدة كلها أو
--     لا شيء، بمعرّف دفعة واحد في السجل.
--   - set_tow_bands: شرائح السطحة حسب المسافة داخل حائل وخارجها (الإعداد tow_bands، فارغ في البداية):
--     تتحقق من الشكل والتكرار والتداخل، والشريحة المحذوفة يُمسح سعرها قبلها (بسجل) فلا يبقى سعر يتيم.
--   - request_margin_alerts: تنبيه الهامش للمشرف (القرار 13) — معرّفات البنود التي قل هامشها عن حد القائد
--     فقط، بلا تكلفة ولا هامش ولا الحد نفسه. التكلفة تبقى في price_costs وrequest_item_costs للقائد وحده.
-- لا تمس الأسعار طلباً معتمداً: approve_request يثبت سعر كل بند (price_locked_at)، و_set_price_row لا يلمس
-- إلا بنود طلبات التسعير المفتوحة غير المثبتة.

-- ===================================================================================
-- سعر واحد لكل أجيال الموديل
-- ===================================================================================

create or replace function public.set_model_price(
  p_item_type text,
  p_item_ref text,
  p_grade text,
  p_vehicle_slug text,
  p_values jsonb
) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_batch uuid := gen_random_uuid();
  v_gen record;
  v_count integer := 0;
  v_values jsonb := coalesce(p_values, '{}'::jsonb);
begin
  if not public.has_permission('prices') then
    raise exception 'forbidden' using errcode = '42501', detail = 'prices';
  end if;
  -- التخصيص بالجيل للقطع وشغل اليد (الطقم لجيله أصلاً، والتصفية لموديلها، والسطحة بلا سيارة)
  if p_item_type is null or p_item_type not in ('part', 'labor') then
    raise exception 'invalid_item_type' using errcode = '22023', detail = coalesce(p_item_type, '');
  end if;
  if jsonb_typeof(v_values) <> 'object' then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  if p_vehicle_slug is null or not exists (select 1 from public.vehicles v where v.slug = p_vehicle_slug) then
    raise exception 'unknown_vehicle' using errcode = '22023', detail = coalesce(p_vehicle_slug, '');
  end if;
  for v_gen in
    select g.id from public.vehicle_generations g where g.vehicle_slug = p_vehicle_slug order by g.sort, g.id
  loop
    perform public._set_price_row(p_item_type, p_item_ref, p_grade, v_gen.id, v_values - 'cost', 'manual', v_batch);
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then
    raise exception 'no_generations' using errcode = '22023', detail = p_vehicle_slug;
  end if;
  perform public.log_activity('price.set_model', 'prices', v_batch::text, null,
    jsonb_build_object('item_type', p_item_type, 'item_ref', p_item_ref, 'grade', p_grade,
      'vehicle_slug', p_vehicle_slug, 'generations', v_count, 'values', v_values - 'cost'));
  return v_count;
end
$$;

-- ===================================================================================
-- شرائح السطحة (الإعداد tow_bands) — المصفوفة كلها تُكتب مرة واحدة
-- ===================================================================================

create or replace function public.set_tow_bands(p_bands jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_band jsonb;
  v_out jsonb := '[]'::jsonb;
  v_keys text[] := '{}';
  v_key text;
  v_label text;
  v_scope text;
  v_from numeric;
  v_to numeric;
  r record;
begin
  if not public.has_permission('prices') then
    raise exception 'forbidden' using errcode = '42501', detail = 'prices';
  end if;
  if p_bands is null or jsonb_typeof(p_bands) <> 'array' or jsonb_array_length(p_bands) > 40 then
    raise exception 'invalid_tow_bands' using errcode = '22023';
  end if;

  for v_band in select value from jsonb_array_elements(p_bands) loop
    if jsonb_typeof(v_band) <> 'object' then
      raise exception 'invalid_tow_bands' using errcode = '22023';
    end if;
    v_key := v_band ->> 'key';
    v_label := btrim(coalesce(v_band ->> 'label', ''));
    v_scope := v_band ->> 'scope';
    if v_key is null or v_key !~ '^[a-z0-9_:+-]{1,40}$' or v_key = any (v_keys) then
      raise exception 'invalid_tow_bands' using errcode = '22023', detail = coalesce(v_key, 'key');
    end if;
    if length(v_label) not between 1 and 60 or v_scope is null or v_scope not in ('inside', 'outside') then
      raise exception 'invalid_tow_bands' using errcode = '22023', detail = v_key;
    end if;
    if jsonb_typeof(v_band -> 'km_from') is distinct from 'number' then
      raise exception 'invalid_tow_bands' using errcode = '22023', detail = v_key;
    end if;
    v_from := (v_band ->> 'km_from')::numeric;
    if v_from < 0 or v_from > 5000 or v_from <> trunc(v_from) then
      raise exception 'invalid_tow_bands' using errcode = '22023', detail = v_key;
    end if;
    if v_band -> 'km_to' is null or v_band -> 'km_to' = 'null'::jsonb then
      v_to := null;
    elsif jsonb_typeof(v_band -> 'km_to') <> 'number' then
      raise exception 'invalid_tow_bands' using errcode = '22023', detail = v_key;
    else
      v_to := (v_band ->> 'km_to')::numeric;
      if v_to <= v_from or v_to > 5000 or v_to <> trunc(v_to) then
        raise exception 'invalid_tow_bands' using errcode = '22023', detail = v_key;
      end if;
    end if;
    v_keys := v_keys || v_key;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'key', v_key, 'label', v_label, 'scope', v_scope, 'km_from', v_from::integer, 'km_to', v_to::integer));
  end loop;

  -- في كل نطاق: الشريحة تبدأ عند نهاية التي قبلها أو بعدها، و«فأكثر» (km_to فارغ) آخر شريحة فقط
  for r in
    select b ->> 'scope' as scope,
      (b ->> 'km_from')::integer as km_from,
      lag(b -> 'km_to') over w as prev_to,
      row_number() over w as n
    from jsonb_array_elements(v_out) as b
    window w as (partition by b ->> 'scope' order by (b ->> 'km_from')::integer, (b ->> 'key'))
  loop
    if r.n > 1 and (r.prev_to is null or r.prev_to = 'null'::jsonb or r.km_from < (r.prev_to #>> '{}')::integer) then
      raise exception 'tow_bands_overlap' using errcode = '22023', detail = r.scope;
    end if;
  end loop;

  -- الشريحة المحذوفة: يُمسح سعرها وضمانها وتوفرها أولاً (والإعداد القديم ما زال يعرف مفتاحها)
  for r in
    select p.item_ref, p.generation_id from public.prices p
    where p.item_type = 'tow' and not (p.item_ref = any (v_keys))
      and (p.price is not null or p.warranty_months is not null or p.available is not null)
  loop
    perform public._set_price_row('tow', r.item_ref, null, r.generation_id,
      '{"price": null, "warranty_months": null, "available": null}'::jsonb, 'manual', null);
  end loop;

  -- الكتابة تمر على محفّز التدقيق (settings_audit) بالقيمة قبل وبعد
  insert into public.settings (key, value, is_public, updated_by)
  values ('tow_bands', v_out, true, auth.uid())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by;
  return v_out;
end
$$;

-- ===================================================================================
-- تنبيه الهامش للمشرف (القرار 13): معرّفات البنود فقط
-- ===================================================================================

-- التكلفة: سعر الشراء المسجّل للبند (request_item_costs) إن وُجد، وإلا تكلفة صف السعر الذي يعطي سعر البند
-- (resolve_price بجيل سيارة البند). الهامش = (السعر − التكلفة) ÷ السعر × 100، نفس marginPercent وisMarginLow
-- في src/lib/domain/pricing.ts. بلا حد (margin_alert_percent فارغ) لا تنبيه.
create or replace function public.request_margin_alerts(p_request uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_threshold numeric := public.setting_num('margin_alert_percent');
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_threshold is null then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(x.id order by x.sort)
    from (
      select i.id, i.sort, i.unit_price,
        coalesce(
          c.purchase_cost,
          (select pc.cost from public.price_costs pc
           where pc.price_id = (public.resolve_price(i.item_type, i.item_ref, i.grade, i.vehicle ->> 'generation_id')).price_id)
        ) as cost
      from public.request_items i
      left join public.request_item_costs c on c.request_item_id = i.id
      where i.request_id = p_request and i.status = 'active'
        and i.item_type in ('part', 'labor', 'key_set', 'tasfiya', 'tow') and i.item_ref is not null
    ) x
    where x.cost is not null and x.unit_price is not null and x.unit_price > 0
      and ((x.unit_price - x.cost)::numeric / x.unit_price) * 100 < v_threshold
  ), '[]'::jsonb);
end
$$;

-- ===================================================================================
-- صلاحيات التنفيذ (نمط 20261216100800_rls.sql): لا شيء للزائر، والجلسة تنفذ والدالة تفحص صلاحيتها
-- ===================================================================================

revoke execute on function
  public.set_model_price(text, text, text, text, jsonb),
  public.set_tow_bands(jsonb),
  public.request_margin_alerts(uuid)
from public, anon, authenticated;

grant execute on function
  public.set_model_price(text, text, text, text, jsonb),
  public.set_tow_bands(jsonb),
  public.request_margin_alerts(uuid)
to authenticated, service_role;
