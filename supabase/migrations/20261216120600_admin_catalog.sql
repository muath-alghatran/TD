-- لوحة التحكم: الكتالوج (docs/brief-v3.0.md §5.6، صلاحية edit_catalog بلا أسعار).
-- كتابة الكتالوج مباشرة بجلسة الموظف (RLS من 20261216100800_rls.sql) ويسجّلها المحفّز track_content_change في
-- content_versions بنسختها السابقة. هذا الملف يضيف:
--   - restore_catalog_version: «استرجع هذه النسخة» — يعيد الصف إلى حاله قبل التعديل (أو يحذف ما أُضيف، أو يعيد
--     ما حُذف)، فيسجّل الاسترجاع نفسه نسخة جديدة فيمكن التراجع عنه. يتحقق من الصلاحية بنفسه.
--   - سياسات إضافية: كتالوج الأعراض ولمبات الطبلون يكتبها من له edit_catalog أيضاً (سياسات RLS تُجمع بـOR).
-- أعمدة الشحن في part_types للقائد وحده: الاسترجاع لا يغيّرها لغير القائد (المحفّز part_types_guard لا يراه
-- مستخدماً نهائياً داخل دالة security definer، فتُثبَّت قيمها الحالية صراحةً).

-- ===================================================================================
-- الأعراض ولمبات الطبلون: الكتالوج أيضاً
-- ===================================================================================

do $$
declare
  t text;
begin
  foreach t in array array['symptoms', 'dash_lights']
  loop
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.has_permission(%L)))',
      t || '_insert_catalog', t, 'edit_catalog');
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.has_permission(%L))) with check ((select public.has_permission(%L)))',
      t || '_update_catalog', t, 'edit_catalog', 'edit_catalog');
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select public.has_permission(%L)))',
      t || '_delete_catalog', t, 'edit_catalog');
  end loop;
end
$$;

-- ===================================================================================
-- استرجاع نسخة
-- ===================================================================================

create or replace function public.restore_catalog_version(p_version bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ver public.content_versions%rowtype;
  v_pk text;
  v_key text;
  v_cols text;
  v_exists boolean;
  v_op text;
  v_state jsonb;
  v_current jsonb;
  v_where text;
  v_leader boolean := public.is_leader();
begin
  select * into v_ver from public.content_versions where id = p_version;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  -- الجداول القابلة للاسترجاع ومفتاح كل منها (صلاحيتها edit_catalog)
  v_pk := case v_ver.table_name
    when 'part_systems' then 'key'
    when 'part_categories' then 'key'
    when 'part_types' then 'key'
    when 'search_aliases' then 'term'
    when 'out_of_scope_terms' then 'term'
    when 'vehicles' then 'slug'
    when 'vehicle_generations' then 'id'
    when 'vehicle_images' then 'generation_id'
    when 'key_sets' then 'id'
    when 'services' then 'slug'
    when 'tasfiya_offers' then 'slug'
    when 'tasfiya_parts' then 'key'
    when 'tasfiya_steps' then 'n'
    when 'diagram_zones' then 'id'
    when 'symptoms' then 'id'
    when 'dash_lights' then 'id'
    else null
  end;
  if v_pk is null then
    raise exception 'forbidden' using errcode = '42501', detail = v_ver.table_name;
  end if;
  if not public.has_permission('edit_catalog') then
    raise exception 'forbidden' using errcode = '42501', detail = 'edit_catalog';
  end if;

  v_state := v_ver.before;
  v_key := coalesce(v_ver.before ->> v_pk, v_ver.after ->> v_pk);
  v_where := format('to_jsonb(t) ->> %L = %L', v_pk, v_key);
  execute format('select exists (select 1 from public.%I t where %s)', v_ver.table_name, v_where) into v_exists;
  if v_exists then
    execute format('select to_jsonb(t) from public.%I t where %s', v_ver.table_name, v_where) into v_current;
  end if;

  if v_state is null then
    -- كانت إضافة: التراجع عنها حذف
    v_op := 'delete';
    if v_exists then
      execute format('delete from public.%I t where %s', v_ver.table_name, v_where);
    end if;
    return jsonb_build_object('op', v_op, 'table_name', v_ver.table_name, 'row_key', v_key);
  end if;

  -- أعمدة الشحن للقائد وحده
  if v_ver.table_name = 'part_types' and not v_leader then
    if v_exists then
      v_state := v_state || jsonb_build_object(
        'default_box', v_current -> 'default_box',
        'ship_policy', v_current -> 'ship_policy',
        'separate_carton', v_current -> 'separate_carton',
        'carrier_approval_required', v_current -> 'carrier_approval_required',
        'vin_exempt', v_current -> 'vin_exempt');
    else
      v_state := v_state || jsonb_build_object(
        'default_box', null, 'ship_policy', 'ship', 'separate_carton', false,
        'carrier_approval_required', false, 'vin_exempt', false);
    end if;
  end if;

  if v_exists then
    v_op := 'update';
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
    from pg_attribute a
    where a.attrelid = format('public.%I', v_ver.table_name)::regclass and a.attnum > 0 and not a.attisdropped;
    execute format(
      'update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) r) where %s',
      v_ver.table_name, v_cols,
      (select string_agg('r.' || quote_ident(a.attname), ', ' order by a.attnum)
         from pg_attribute a
        where a.attrelid = format('public.%I', v_ver.table_name)::regclass and a.attnum > 0 and not a.attisdropped),
      v_ver.table_name, v_where)
    using v_state;
  else
    v_op := 'insert';
    execute format('insert into public.%I select (jsonb_populate_record(null::public.%I, $1)).*', v_ver.table_name, v_ver.table_name)
    using v_state;
  end if;
  return jsonb_build_object('op', v_op, 'table_name', v_ver.table_name, 'row_key', v_key);
end
$$;

-- ===================================================================================
-- صلاحيات التنفيذ (نمط 20261216100800_rls.sql): لا شيء للزائر، والدالة تفحص صلاحيتها
-- ===================================================================================

revoke execute on function public.restore_catalog_version(bigint) from public, anon, authenticated;
grant execute on function public.restore_catalog_version(bigint) to authenticated, service_role;
