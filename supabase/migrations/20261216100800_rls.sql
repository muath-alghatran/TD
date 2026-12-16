-- RLS لكل جدول (docs/brief-v3.0.md §3، والملحق ب 8 و12)، والصلاحيات الصريحة، والتعديلات المباشرة.
--
-- Supabase يمنح anon وauthenticated كل شيء على كل جدول جديد في public، فيُسحب هنا كل شيء ثم يُمنح
-- الأدنى صراحة، وRLS خط الحماية الأخير. الأسعار والتكاليف والرسوم والمستخدمون والإعدادات للقائد
-- وحده (is_leader = دور leader وجلسة aal2) ولا تُمنح لغيره. الأسعار لا تُكتب إلا بدوالها.
-- الدوال الداخلية تُسحب منها صلاحية التنفيذ، ويُمنح تنفيذ واجهة الموقع واللوحة فقط.
-- أي ترحيل لاحق ينشئ دالة داخلية يسحب صلاحيتها بنفسه (Supabase يمنحها تلقائياً).

-- ===================================================================================
-- RLS على كل جدول، وسحب الصلاحيات الافتراضية
-- ===================================================================================

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end
$$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ===================================================================================
-- التعديلات المباشرة من اللوحة على الطلب وبنوده: سجل زمني ونشاط
-- (المحفّز السابق بصلاحية المستدعي يعرف أن الكاتب جلسة لا دالة، واللاحق يكتب السجل)
-- ===================================================================================

create or replace function public.mark_direct_edit() returns trigger
language plpgsql as $$
begin
  if public.is_end_user() then
    perform set_config('td.direct_edit', 'on', true);
    -- شرطان متداخلان: حقول request_items لا توجد في requests
    if tg_table_name = 'request_items' then
      if new.part_number is distinct from old.part_number or new.alternatives is distinct from old.alternatives
         or new.brand is distinct from old.brand then
        new.matched_by := case when new.part_number is not null then auth.uid() end;
        new.matched_at := case when new.part_number is not null then now() end;
      end if;
    end if;
  end if;
  return new;
end
$$;

create or replace function public.after_direct_edit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request uuid;
  v_before jsonb := to_jsonb(old);
  v_after jsonb := to_jsonb(new);
  v_changed jsonb;
begin
  if coalesce(current_setting('td.direct_edit', true), '') <> 'on' then
    return null;
  end if;
  select coalesce(jsonb_object_agg(k, v_after -> k), '{}') into v_changed
  from jsonb_object_keys(v_after) as k
  where k not in ('updated_at') and (v_before -> k) is distinct from (v_after -> k);
  if v_changed = '{}'::jsonb then
    return null;
  end if;
  if tg_table_name = 'request_items' then
    v_request := new.request_id;
    if new.status is distinct from old.status then
      perform public._recalc_request(new.request_id);
      if new.status in ('unavailable', 'removed') then
        insert into public.demand_gap (part_name, reason, customer_id, vehicle, request_id, make, model)
        select new.label, case new.status when 'unavailable' then 'unavailable' else 'removed_item' end,
          r.customer_id, new.vehicle, r.id, coalesce(v.brand_ar, ''), coalesce(v.model_ar, '')
        from public.requests r
        left join public.vehicles v on v.slug = coalesce(new.vehicle ->> 'vehicle_slug', r.vehicle_slug)
        where r.id = new.request_id;
        update public.price_requests set status = 'cancelled' where request_item_id = new.id and status = 'open';
      end if;
    end if;
  else
    v_request := new.id;
  end if;
  perform public._request_event(v_request, 'edit', null, null,
    jsonb_build_object('table', tg_table_name, 'id', new.id, 'changes', v_changed), 'staff');
  perform public.log_activity(tg_table_name || '.edit', tg_table_name, new.id::text,
    (select jsonb_object_agg(k, v_before -> k) from jsonb_object_keys(v_changed) as k), v_changed);
  return null;
end
$$;

create trigger requests_mark_direct_edit before update on public.requests
  for each row execute function public.mark_direct_edit();
create trigger requests_after_direct_edit after update on public.requests
  for each row execute function public.after_direct_edit();
create trigger request_items_mark_direct_edit before update on public.request_items
  for each row execute function public.mark_direct_edit();
create trigger request_items_after_direct_edit after update on public.request_items
  for each row execute function public.after_direct_edit();

-- تدقيق ما يكتبه القائد مباشرة
create trigger request_item_costs_audit after insert or update or delete on public.request_item_costs
  for each row execute function public.audit_row('request_item_id');
create trigger cash_closings_audit after insert or update or delete on public.cash_closings
  for each row execute function public.audit_row();
create trigger customer_notes_audit after insert or delete on public.customer_notes
  for each row execute function public.audit_row();

-- ===================================================================================
-- الإدارة
-- ===================================================================================

grant select, insert, update, delete on public.staff to authenticated;
create policy staff_select on public.staff for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy staff_insert on public.staff for insert to authenticated
  with check ((select public.is_leader()));
create policy staff_update on public.staff for update to authenticated
  using ((select public.is_leader())) with check ((select public.is_leader()));
create policy staff_delete on public.staff for delete to authenticated
  using ((select public.is_leader()));

grant select on public.permissions to authenticated;
create policy permissions_select on public.permissions for select to authenticated
  using ((select public.is_staff()));

grant select, insert, delete on public.staff_permissions to authenticated;
create policy staff_permissions_select on public.staff_permissions for select to authenticated
  using (staff_id = (select auth.uid()) or (select public.is_leader()));
create policy staff_permissions_insert on public.staff_permissions for insert to authenticated
  with check ((select public.is_leader()));
create policy staff_permissions_delete on public.staff_permissions for delete to authenticated
  using ((select public.is_leader()));

grant select on public.settings to anon;
grant select, insert, update on public.settings to authenticated;
create policy settings_select on public.settings for select to anon, authenticated
  using (is_public or (select public.is_staff()));
create policy settings_insert on public.settings for insert to authenticated
  with check ((select public.is_leader()));
create policy settings_update on public.settings for update to authenticated
  using ((select public.is_leader())) with check ((select public.is_leader()));

grant select on public.activity_log to authenticated;
create policy activity_log_select on public.activity_log for select to authenticated
  using ((select public.is_leader()));

grant select on public.staff_logins to authenticated;
create policy staff_logins_select on public.staff_logins for select to authenticated
  using ((select public.is_leader()));

grant select, insert, update, delete on public.saved_views to authenticated;
create policy saved_views_own on public.saved_views for all to authenticated
  using (staff_id = (select auth.uid()) and (select public.is_staff()))
  with check (staff_id = (select auth.uid()) and (select public.is_staff()));

grant select, insert, delete on public.media to authenticated;
grant update (alt, width, height) on public.media to authenticated;
create policy media_select on public.media for select to authenticated
  using (uploaded_by = (select auth.uid()) or (select public.is_staff()));
create policy media_insert on public.media for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and ((select public.is_staff()) or kind in ('istimara', 'review', 'return', 'damage'))
  );
create policy media_update on public.media for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy media_delete on public.media for delete to authenticated
  using ((select public.is_leader()));

-- rate_limits وinvoice_counters: RLS بلا سياسات ولا صلاحيات (الدوال فقط)

-- ===================================================================================
-- المحتوى: قراءة عامة، والكتابة بصلاحية الكتالوج أو المحتوى، والضمان والجودات والحجز للقائد
-- ===================================================================================

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('part_systems', 'edit_catalog'),
      ('part_categories', 'edit_catalog'),
      ('part_types', 'edit_catalog'),
      ('search_aliases', 'edit_catalog'),
      ('out_of_scope_terms', 'edit_catalog'),
      ('vehicles', 'edit_catalog'),
      ('vehicle_generations', 'edit_catalog'),
      ('vehicle_images', 'edit_catalog'),
      ('key_sets', 'edit_catalog'),
      ('services', 'edit_catalog'),
      ('tasfiya_offers', 'edit_catalog'),
      ('tasfiya_parts', 'edit_catalog'),
      ('tasfiya_steps', 'edit_catalog'),
      ('diagram_zones', 'edit_catalog'),
      ('symptoms', 'edit_content'),
      ('dash_lights', 'edit_content'),
      ('faq', 'edit_content'),
      ('policies', 'edit_content'),
      ('grades', 'settings'),
      ('warranty_rules', 'prices'),
      ('booking_rules', 'settings'),
      ('booking_periods', 'settings')
    ) as x(name, perm)
  loop
    execute format('grant select on public.%I to anon, authenticated', t.name);
    execute format('grant insert, update, delete on public.%I to authenticated', t.name);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t.name || '_select', t.name);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.has_permission(%L)))',
      t.name || '_insert', t.name, t.perm);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.has_permission(%L))) with check ((select public.has_permission(%L)))',
      t.name || '_update', t.name, t.perm, t.perm);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select public.has_permission(%L)))',
      t.name || '_delete', t.name, t.perm);
  end loop;
end
$$;

-- المركز: بيانات المنشأة من الإعدادات (القائد)، ونصوص السطحة من المحتوى
grant select on public.site to anon, authenticated;
grant update (tow_policy, tow_scope, tow_excludes) on public.site to authenticated;
create policy site_select on public.site for select to anon, authenticated using (true);
create policy site_update on public.site for update to authenticated
  using ((select public.has_permission('edit_content'))) with check ((select public.has_permission('edit_content')));

-- قوالب الرسائل ونسخ المحتوى للموظفين
grant select, insert, update, delete on public.message_templates to authenticated;
create policy message_templates_select on public.message_templates for select to authenticated
  using ((select public.is_staff()));
create policy message_templates_insert on public.message_templates for insert to authenticated
  with check ((select public.has_permission('edit_content')));
create policy message_templates_update on public.message_templates for update to authenticated
  using ((select public.has_permission('edit_content'))) with check ((select public.has_permission('edit_content')));
create policy message_templates_delete on public.message_templates for delete to authenticated
  using ((select public.has_permission('edit_content')));

grant select on public.content_versions to authenticated;
create policy content_versions_select on public.content_versions for select to authenticated
  using ((select public.has_permission('edit_content')) or (select public.has_permission('edit_catalog')));

-- ===================================================================================
-- الأسعار: قراءة السعر للعامة حسب «إظهار الأسعار»، والتكلفة للقائد وحده، والكتابة بالدوال فقط
-- ===================================================================================

grant select on public.prices to anon, authenticated;
create policy prices_select on public.prices for select to anon, authenticated
  using ((select public.show_prices()) or (select public.is_staff()));

grant select on public.price_costs to authenticated;
create policy price_costs_select on public.price_costs for select to authenticated
  using ((select public.is_leader()));

grant select on public.price_history to authenticated;
create policy price_history_select on public.price_history for select to authenticated
  using ((select public.is_staff()) and (field <> 'cost' or (select public.is_leader())));

grant select on public.price_requests to authenticated;
create policy price_requests_select on public.price_requests for select to authenticated
  using ((select public.is_staff()));

-- ===================================================================================
-- العملاء والطلبات
-- ===================================================================================

grant select on public.customers to authenticated;
grant update (name, marketing_consent, marketing_consent_at) on public.customers to authenticated;
create policy customers_select on public.customers for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy customers_update_own on public.customers for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, insert on public.customer_notes to authenticated;
create policy customer_notes_select on public.customer_notes for select to authenticated
  using ((select public.is_staff()));
create policy customer_notes_insert on public.customer_notes for insert to authenticated
  with check ((select public.is_staff()) and author = (select auth.uid()));

do $$
declare
  t text;
begin
  foreach t in array array['customer_vehicles', 'addresses'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (customer_id = (select auth.uid()) or (select public.is_staff()))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (customer_id = (select auth.uid()))',
      t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (customer_id = (select auth.uid())) with check (customer_id = (select auth.uid()))',
      t || '_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (customer_id = (select auth.uid()))',
      t || '_delete', t);
  end loop;
end
$$;

grant select, insert, update, delete on public.carts to authenticated;
create policy carts_own on public.carts for all to authenticated
  using (customer_id = (select auth.uid())) with check (customer_id = (select auth.uid()));

-- الطلب: العميل يقرأ طلباته فقط، والموظف يقرأ الكل. التعديل المباشر للموعد ورقم الهيكل والكشفية
-- و«تحتاج تدخل» بصلاحية الاعتماد، والباقي بالدوال
grant select on public.requests to authenticated;
grant update (approved_date, approved_time, vin, kashfiya, needs_attention) on public.requests to authenticated;
create policy requests_select on public.requests for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_staff()));
create policy requests_update_staff on public.requests for update to authenticated
  using ((select public.has_permission('approve'))) with check ((select public.has_permission('approve')));

grant select on public.request_items to authenticated;
grant update (part_number, alternatives, brand, status) on public.request_items to authenticated;
create policy request_items_select on public.request_items for select to authenticated
  using ((select public.is_staff()) or public.owns_request(request_id));
create policy request_items_update_staff on public.request_items for update to authenticated
  using ((select public.has_permission('approve'))) with check ((select public.has_permission('approve')));

grant select, insert, update, delete on public.request_item_costs to authenticated;
create policy request_item_costs_leader on public.request_item_costs for all to authenticated
  using ((select public.is_leader())) with check ((select public.is_leader()));

grant select on public.request_services to authenticated;
create policy request_services_select on public.request_services for select to authenticated
  using ((select public.is_staff()) or public.owns_request(request_id));

grant select on public.request_events to authenticated;
create policy request_events_select on public.request_events for select to authenticated
  using (
    (select public.is_staff())
    or (type in ('stage', 'payment', 'shipment', 'edit') and public.owns_request(request_id))
  );

grant select, insert on public.request_notes to authenticated;
create policy request_notes_select on public.request_notes for select to authenticated
  using ((select public.is_staff()));
create policy request_notes_insert on public.request_notes for insert to authenticated
  with check ((select public.is_staff()) and author = (select auth.uid()));

grant select on public.stage_transitions to authenticated;
create policy stage_transitions_select on public.stage_transitions for select to authenticated using (true);

grant select on public.discount_requests to authenticated;
create policy discount_requests_select on public.discount_requests for select to authenticated
  using ((select public.is_staff()));

grant select on public.demand_gap to authenticated;
create policy demand_gap_select on public.demand_gap for select to authenticated
  using ((select public.has_permission('reports')));

-- ===================================================================================
-- الدفع والفواتير والوثائق والتقييم والإرجاع والرسائل
-- ===================================================================================

grant select on public.payments to authenticated;
create policy payments_select on public.payments for select to authenticated
  using ((select public.is_staff()) or public.owns_request(request_id));

grant select, insert, update on public.cash_closings to authenticated;
create policy cash_closings_select on public.cash_closings for select to authenticated
  using ((staff_id = (select auth.uid()) and (select public.is_staff())) or (select public.is_leader()));
create policy cash_closings_insert on public.cash_closings for insert to authenticated
  with check (staff_id = (select auth.uid()) and (select public.is_staff()) and status = 'submitted');
create policy cash_closings_update on public.cash_closings for update to authenticated
  using ((select public.is_leader())) with check ((select public.is_leader()));

grant select on public.invoices to authenticated;
create policy invoices_select on public.invoices for select to authenticated
  using ((select public.is_staff()) or public.owns_request(request_id));

grant select on public.maintenance_documents to authenticated;
create policy maintenance_documents_select on public.maintenance_documents for select to authenticated
  using ((select public.is_staff()) or (request_id is not null and public.owns_request(request_id)));

grant select on public.reviews to anon, authenticated;
grant update (status, show_name) on public.reviews to authenticated;
create policy reviews_select on public.reviews for select to anon, authenticated
  using (status = 'published' or (select public.is_staff()) or public.owns_request(request_id));
create policy reviews_update on public.reviews for update to authenticated
  using ((select public.has_permission('edit_content')) or (select public.has_permission('approve')))
  with check ((select public.has_permission('edit_content')) or (select public.has_permission('approve')));

grant select on public.returns to authenticated;
grant update (status, shipping_borne_by, inspection_result, part_fate, return_shipment_id, refund_amount, decided_by)
  on public.returns to authenticated;
create policy returns_select on public.returns for select to authenticated
  using ((select public.is_staff()) or public.owns_request(request_id));
create policy returns_update on public.returns for update to authenticated
  using ((select public.has_permission('approve')) or (select public.has_permission('refund')))
  with check ((select public.has_permission('approve')) or (select public.has_permission('refund')));

grant select on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated
  using ((select public.is_staff()));

-- ===================================================================================
-- الشحن
-- ===================================================================================

do $$
declare
  t text;
begin
  -- يقرؤها الموقع لحساب الرسوم والوعد، والقائد وحده يكتب (الرسوم)
  foreach t in array array['origins', 'fee_zones', 'shipping_rates', 'cities', 'city_lanes'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.has_permission(%L)))',
      t || '_insert', t, 'fees');
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.has_permission(%L))) with check ((select public.has_permission(%L)))',
      t || '_update', t, 'fees', 'fees');
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select public.has_permission(%L)))',
      t || '_delete', t, 'fees');
  end loop;
  -- للموظفين قراءة، والقائد وحده يكتب
  foreach t in array array['carriers', 'carrier_pickups', 'suppliers', 'agent_tasks'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_staff()))', t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.is_leader()))', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.is_leader())) with check ((select public.is_leader()))',
      t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.is_leader()))', t || '_delete', t);
  end loop;
  -- التكاليف للقائد وحده قراءة وكتابة (القرار 13، والملحق ب 8)
  foreach t in array array['shipment_costs', 'inventory_costs', 'agent_task_costs'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select public.is_leader())) with check ((select public.is_leader()))',
      t || '_leader', t);
  end loop;
end
$$;

grant select on public.shipments to authenticated;
grant update (tracking_number, tracking_url, label_url, carrier_ref, transport_doc_no, freight_office, expected_at,
  last_checked_at, pod_url, billed_weight_g, declared_value) on public.shipments to authenticated;
create policy shipments_select on public.shipments for select to authenticated
  using ((select public.is_staff()) or (request_id is not null and public.owns_request(request_id)));
create policy shipments_update on public.shipments for update to authenticated
  using ((select public.has_permission('ship'))) with check ((select public.has_permission('ship')));

grant select on public.shipment_packages, public.shipment_items to authenticated;
create policy shipment_packages_select on public.shipment_packages for select to authenticated
  using ((select public.is_staff()));
create policy shipment_items_select on public.shipment_items for select to authenticated
  using ((select public.is_staff()));

grant select on public.shipment_events to authenticated;
create policy shipment_events_select on public.shipment_events for select to authenticated
  using (
    (select public.is_staff())
    or exists (
      select 1 from public.shipments s
      where s.id = shipment_id and s.request_id is not null and public.owns_request(s.request_id)
    )
  );

grant select on public.arrival_checks to authenticated;
create policy arrival_checks_select on public.arrival_checks for select to authenticated
  using ((select public.is_staff()) or public.owns_request(request_id));

grant select, insert, update, delete on public.inventory to authenticated;
create policy inventory_select on public.inventory for select to authenticated using ((select public.is_staff()));
create policy inventory_insert on public.inventory for insert to authenticated with check ((select public.is_leader()));
create policy inventory_update on public.inventory for update to authenticated
  using ((select public.has_permission('ship'))) with check ((select public.has_permission('ship')));
create policy inventory_delete on public.inventory for delete to authenticated using ((select public.is_leader()));

grant select, insert on public.inventory_moves to authenticated;
create policy inventory_moves_select on public.inventory_moves for select to authenticated using ((select public.is_staff()));
create policy inventory_moves_insert on public.inventory_moves for insert to authenticated
  with check ((select public.has_permission('ship')) and actor = (select auth.uid())
    and reason in ('restock_receive', 'return_restock', 'adjust'));

-- ===================================================================================
-- تنفيذ الدوال: يُسحب الكل، ثم تُمنح واجهة الموقع واللوحة ومساعدات السياسات
-- ===================================================================================

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- مساعدات تقرؤها السياسات والمحفّزات بصلاحية المستدعي
grant execute on function
  public.is_staff(), public.is_leader(), public.has_permission(text), public.owns_request(uuid),
  public.show_prices(), public.jwt_aal(), public.jwt_issued_at(), public.is_end_user(), public.riyadh_date(timestamptz),
  public.mask_phone(text), public.shipment_transition_ok(text, text)
to anon, authenticated;

-- الموقع للزائر والعميل
grant execute on function
  public.resolve_price(text, text, text, text), public.resolve_warranty(text, text), public.public_setting(text),
  public.quote_shipping(jsonb, text, integer), public.check_rate_limit(text, text), public.log_demand_gap(jsonb),
  public.token_document(text), public.token_invoice(text), public.token_review(text), public.submit_review(text, jsonb),
  public.staff_login_failed(text, text, text), public.staff_login_status(text)
to anon, authenticated;

-- العميل بجلسته
grant execute on function
  public.ensure_customer(text), public.submit_order(jsonb), public.customer_cancel(uuid, text),
  public.customer_resume(uuid, jsonb), public.customer_update_address(uuid, uuid), public.submit_return(uuid, jsonb),
  public.arrival_check(uuid, integer, boolean, text)
to authenticated;

-- اللوحة بجلسة الموظف (كل دالة تفحص صلاحيتها)
grant execute on function
  public.transition_request(uuid, text, text, text), public.force_request_stage(uuid, text, text, text),
  public.approve_request(uuid, text, text, date, text, jsonb, text),
  public.mark_message_opened(uuid, text, text), public.mark_payment_link_sent(uuid, uuid), public.expire_payment(uuid),
  public.confirm_payment(uuid, text, integer, text, text), public.refund_payment(uuid, integer, text, text, text),
  public.issue_invoice(uuid), public.issue_credit_note(uuid, text), public.revoke_invoice_token(uuid),
  public.set_price(text, text, text, text, jsonb), public.set_cost(uuid, integer), public.apply_price_batch(jsonb),
  public.price_request_resolve(uuid, integer, text, smallint),
  public.request_discount(uuid, integer, smallint, text), public.decide_discount(uuid, boolean, text),
  public.add_request_items(uuid, jsonb), public.set_customer_blocked(uuid, boolean, text),
  public.create_shipment(uuid, jsonb),
  public.record_shipment_event(uuid, text, timestamptz, text, text, text, text, boolean),
  public.set_city_active(text, boolean),
  public.staff_login_succeeded(text, text), public.staff_mark_password_changed(),
  public.staff_revoke_sessions(uuid), public.staff_sessions(uuid)
to authenticated;
