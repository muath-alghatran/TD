-- تشديد أمني بعد مراجعة الإصدار 3.0 (docs/report-v3.0.md §12، والقرارات من 358): كل بند ثغرة أُثبتت باختبار
-- ثم أُغلقت هنا، واختبارها في src/lib/db/sql/security-hardening.test.ts.
--   1. الدخول وحد المحاولات: دوال القفل والعدّ للخادم وحده (المفتاح السري)، فلا يقفل زائرٌ حساب موظف ولا
--      يستنزف عدّاد غيره، وتغيير كلمة المرور المؤقتة لا يُعلَّم إلا من الخادم بعد التغيير فعلاً.
--   2. الموظف: is_staff() لمكتب العمل وحده (القائد والمشرف) بعد تغيير كلمة المرور المؤقتة. المندوب لا يقرأ
--      صفوف الطلبات ولا العملاء (الملحق ب 6.5: مهمته من دالة، وهي المرحلة ب).
--   3. قفل السعر: حالة البند لا تُكتب مباشرة (بدالتَي «غير متوفر» و«أرجعه» فقط)، والدفعة لا تتجاوز المتبقي.
--   4. الصور: صف media بحاويته ومساره حسب نوعه وصاحبه، وحاوية catalog تُقرأ من الخادم وللموظف فقط.
--   5. ما لا يكتبه الموقع مباشرة يُسحب: تعديل وحذف العناوين، وتعديل الإرجاع، وقراءة التقييمات للزائر،
--      وأعمدة المصدر الداخلية، وحد تنبيه الهامش لغير القائد.
--   6. «بانتظار بيانات منك» لا يُستأنف بلا البيانات، وطلب عرض الشحن بحدود السلة، وروابط الشحنة https،
--      ومفتاح القطعة أو الخدمة أو الطقم أو العرض (مرجع السعر) لا يغيّره غير القائد.

-- ===================================================================================
-- 1) الدخول وحد المحاولات: للخادم وحده
-- ===================================================================================

-- الخادم يعدّ بمفتاحه السري بعد أن يحدد الموضوع (الجوال أو عنوان الجهاز): الزائر لا ينادي العدّاد مباشرة
-- فيستنزف حد غيره. نطاق demand_gap للطلب المفقود من زائر (30 كل 10 دقائق لكل عنوان).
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
    when 'demand_gap' then v_window := 600; v_max := 30;
    else raise exception 'unknown_rate_scope' using errcode = 'invalid_parameter_value';
  end case;
  if p_subject is null or length(p_subject) = 0 or length(p_subject) > 200 then
    raise exception 'invalid_subject' using errcode = 'invalid_parameter_value';
  end if;
  return public.hit_rate_limit(p_scope || ':' || p_subject, v_window, v_max);
end
$$;

revoke execute on function public.check_rate_limit(text, text) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, text) to service_role;

-- القفل وتسجيل المحاولة الخاطئة: كان الزائر يناديهما مباشرة فيقفل أي حساب باسمه ويكتب في سجل الدخول
revoke execute on function public.staff_login_failed(text, text, text) from public, anon, authenticated;
revoke execute on function public.staff_login_status(text) from public, anon, authenticated;
grant execute on function public.staff_login_failed(text, text, text), public.staff_login_status(text) to service_role;

-- علامة «غيّر كلمة المرور»: يرفعها الخادم بعد نجاح التغيير في مزوّد الدخول، لا الموظف بجلسته المؤقتة
revoke execute on function public.staff_mark_password_changed() from public, anon, authenticated;

create or replace function public.staff_password_changed(p_staff uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.staff set must_change_password = false where id = p_staff and active;
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end
$$;

revoke execute on function public.staff_password_changed(uuid) from public, anon, authenticated;
grant execute on function public.staff_password_changed(uuid) to service_role;

-- الطلب المفقود: العميل بجلسته، والزائر عبر الخادم بحد لكل عنوان (كان عدّاد الزوار واحداً يملؤه أي زائر)
revoke execute on function public.log_demand_gap(jsonb) from public, anon;

-- ===================================================================================
-- 2) الموظف: مكتب العمل وحده، وبعد تغيير كلمة المرور المؤقتة
-- ===================================================================================

-- كل سياسات القراءة والصلاحيات تمر من هنا. المندوب (agent) موظف يدخل اللوحة لكنه لا يقرأ الطلبات ولا العملاء
-- ولا أي جدول داخلي: RLS تحجب صفوفاً لا أعمدة، ومهمته تصله لاحقاً من دالة ترجع حقول البوليصة وحدها. وجلسة
-- كلمة المرور المؤقتة لا تفتح شيئاً قبل تغييرها (كان تخطي الشاشة بنداء مباشر يفتح كل شيء).
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from public.staff s
    where s.id = auth.uid()
      and s.active
      and s.role in ('leader', 'supervisor')
      and not s.must_change_password
      and (s.sessions_revoked_at is null or public.jwt_issued_at() > s.sessions_revoked_at)
      and (not s.mfa_required or public.jwt_aal() = 'aal2')
  )
$$;

-- ===================================================================================
-- 3) قفل السعر والدفع
-- ===================================================================================

-- حالة البند كانت تُكتب مباشرة بصلاحية الاعتماد في أي مرحلة: شطب بند بعد الدفع يعيد حساب المجموع والفاتورة.
-- الطريق الوحيد order_item_unavailable وorder_item_restore (قبل الاعتماد، وبإعادة العرض).
revoke update (status) on public.request_items from authenticated;

-- الإرجاع يتقدم بدالته (return_progress) بصلاحيتها وشروطها: الكتابة المباشرة كانت تغيّر مبلغ الاسترداد والحالة
revoke update (status, shipping_borne_by, inspection_result, part_fate, return_shipment_id, refund_amount, decided_by)
  on public.returns from authenticated;
drop policy if exists returns_update on public.returns;

-- الدفعة لا تتجاوز المتبقي على الطلب: تسجيل مبلغ أكبر من الإجمالي أو تكراره كان مقبولاً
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
  -- الرفع يلغي الدفعة المدرجة للتو: المعاملة كلها تسقط
  if v_net > coalesce(r.total, r.amount) then
    raise exception 'amount_exceeds_due' using errcode = '22023',
      detail = greatest(coalesce(r.total, r.amount) - (v_net - p_amount), 0)::text;
  end if;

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

-- ===================================================================================
-- 4) الصور: الصف بحاويته ومساره، وحاوية catalog للخادم والموظف
-- ===================================================================================

-- الحاوية من النوع (bucketFor في src/lib/media/types.ts)، والمسار «<صاحب الصف>/<النوع>/<معرّف>.<صيغة>» كما
-- يكتبه src/lib/media/store.ts. كان أي صاحب جلسة يكتب صفاً يشير إلى ملف غيره في أي حاوية، ثم يطلب رابطه.
create or replace function public._media_row_ok(p_bucket text, p_path text, p_kind text, p_owner uuid) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select p_owner is not null
    and p_bucket = case
      when p_kind in ('istimara', 'review', 'return', 'damage') then 'customer'
      when p_kind in ('package', 'receipt') then 'shipping'
      when p_kind = 'supplier_invoice' then 'leader'
      else 'catalog'
    end
    and p_path ~ ('^' || p_owner::text || '/' || p_kind
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](webp|png|jpg)$')
$$;

revoke execute on function public._media_row_ok(text, text, text, uuid) from public, anon;
grant execute on function public._media_row_ok(text, text, text, uuid) to authenticated, service_role;

-- الكتابة حسب النوع بصلاحيته (مطابقة لسياسات الحاويات): العميل لأنواعه الأربعة، والكتالوج والمحتوى لصورهما،
-- وصور الوثيقة لمن يعتمد، وصور الشحن لمن يشحن، وفاتورة المورد للقائد
drop policy if exists media_insert on public.media;
create policy media_insert on public.media for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and public._media_row_ok(bucket, path, kind, uploaded_by)
    and (
      kind in ('istimara', 'review', 'return', 'damage')
      or (kind in ('catalog', 'vehicle', 'key_set', 'other')
        and ((select public.has_permission('edit_catalog')) or (select public.has_permission('edit_content'))))
      or (kind = 'document_photo'
        and ((select public.has_permission('approve')) or (select public.has_permission('edit_catalog'))
          or (select public.has_permission('edit_content'))))
      or (kind in ('package', 'receipt') and (select public.has_permission('ship')))
      or (kind = 'supplier_invoice' and (select public.is_leader()))
    )
  );

-- فاتورة المورد للقائد وحده (القرار 13): صفها لا يظهر لغيره
drop policy if exists media_select on public.media;
create policy media_select on public.media for select to authenticated
  using (
    uploaded_by = (select auth.uid())
    or ((select public.is_staff()) and (kind <> 'supplier_invoice' or (select public.is_leader())))
  );

-- النص البديل والمقاسات لمن يحرر الكتالوج أو المحتوى (كانت لكل موظف)
drop policy if exists media_update on public.media;
create policy media_update on public.media for update to authenticated
  using ((select public.has_permission('edit_catalog')) or (select public.has_permission('edit_content')))
  with check ((select public.has_permission('edit_catalog')) or (select public.has_permission('edit_content')));

-- حاوية catalog فيها صور وثائق الصيانة (سيارات العملاء): كان أي زائر يوقّع رابط أي ملف فيها بمفتاح الموقع
-- العام. الصور العامة تُخدم من /media/<معرّف> والوثيقة من /verify/<رمز>/photo/<مفتاح>، وكلاهما يوقّع من الخادم.
do $$
begin
  if to_regclass('storage.objects') is null then
    return;
  end if;
  execute 'drop policy if exists td_catalog_read on storage.objects';
  execute $p$create policy td_catalog_read on storage.objects for select to authenticated
    using (bucket_id = 'catalog' and public.is_staff())$p$;
exception when insufficient_privilege then
  -- تُضبط من لوحة Supabase (Storage ← Policies) إن لم تسمح الصلاحية: td_catalog_read للموظفين فقط
  raise warning 'storage policy td_catalog_read not replaced: %', sqlerrm;
end
$$;

-- صورة التقييم من نوع التقييم فقط (كان يُقبل معرّف أي صورة)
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
  if nullif(p_review ->> 'photo_media_id', '') is not null then
    if (p_review ->> 'photo_media_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       or not exists (
         select 1 from public.media m where m.id = (p_review ->> 'photo_media_id')::uuid and m.kind = 'review'
       ) then
      raise exception 'unknown_media' using errcode = '22023';
    end if;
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

-- ===================================================================================
-- 5) ما لا يكتبه الموقع مباشرة يُسحب
-- ===================================================================================

-- العنوان يُضاف ولا يُعدَّل ولا يُحذف مباشرة: صف العنوان مرجع طلبات قائمة، وتعديله بعد الاعتماد كان يغيّر وجهة
-- الشحنة برسوم مدينة أخرى. التصحيح بـcustomer_update_address (داخل المدينة وقبل البوليصة) أو بعنوان جديد.
revoke update, delete on public.addresses from authenticated;
drop policy if exists addresses_update on public.addresses;
drop policy if exists addresses_delete on public.addresses;

-- التقييمات: لا قارئ عام لها في الموقع، وصفها فيه رمز التقييم ورقم الطلب. تبقى لصاحب الطلب وللموظف
revoke select on public.reviews from anon;
drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews for select to authenticated
  using ((select public.is_staff()) or public.owns_request(request_id));

-- المصادر: الموقع يقرأ الاسم والمدينة والترتيب فقط. جوال المندوب وعنوانه وملاحظاته للموظفين
revoke select on public.origins from anon;
grant select (id, name, city, sort) on public.origins to anon;
drop policy if exists origins_select on public.origins;
create policy origins_select on public.origins for select to anon using (true);
create policy origins_select_staff on public.origins for select to authenticated using ((select public.is_staff()));

-- حد تنبيه الهامش للقائد وحده (القرار 13): المشرف يرى التنبيه من order_margin_low لا الحد نفسه
drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select to anon, authenticated
  using (
    is_public
    or ((select public.is_staff()) and (key <> 'margin_alert_percent' or (select public.is_leader())))
  );

-- ===================================================================================
-- 6) شروط وحدود
-- ===================================================================================

-- data_complete: ما طلبه المشرف (awaiting_fields) وصل فعلاً. كان العميل يستأنف الطلب بنداء الانتقال مباشرة
-- بلا رقم الهيكل ولا العنوان، فيرجع العدّاد ويُعتمد الطلب ناقصاً.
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
    when 'data_complete' then
      return not (
          'vin' = any (coalesce(p_request.awaiting_fields, '{}'))
          and p_request.vin is null and p_request.istimara_media_id is null
        )
        and not (
          'address' = any (coalesce(p_request.awaiting_fields, '{}'))
          and not public._address_complete(p_request.address_id)
        );
    else
      raise exception 'unknown_condition' using detail = p_cond;
  end case;
end
$$;

-- القاعدة تُزرع من supabase/seed.sql (بالشرط الجديد)، وهذا للقواعد المزروعة قبل هذا الترحيل
update public.stage_transitions set requires = array['data_complete']::text[]
where kind = 'part' and from_stage = 'awaiting_data' and to_stage = 'requested' and permission = 'customer';

-- العميل يكمل «بانتظار بيانات منك»: ما طلبه المشرف صراحةً يبقى ناقصاً حتى يصل، حتى في طلب بلا توصيل
create or replace function public.customer_resume(p_request uuid, p_data jsonb) returns public.requests
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.requests;
  v_uid uuid := auth.uid();
  v_vin text := nullif(upper(btrim(p_data ->> 'vin')), '');
  v_istimara uuid := nullif(p_data ->> 'istimara_media_id', '')::uuid;
  v_address uuid := nullif(p_data ->> 'address_id', '')::uuid;
  v_asked text[];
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
  v_asked := coalesce(r.awaiting_fields, '{}');
  if v_vin is not null then
    if v_vin !~ '^[A-HJ-NPR-Z0-9]{17}$' then
      raise exception 'invalid_vin' using errcode = '22023';
    end if;
    r.vin := v_vin;
  end if;
  if v_istimara is not null then
    if not exists (
      select 1 from public.media m where m.id = v_istimara and m.uploaded_by = v_uid and m.kind = 'istimara'
    ) then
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

  if (r.fulfillment in ('ship', 'local') or 'address' = any (v_asked)) and not public._address_complete(r.address_id) then
    v_missing := v_missing || 'address'::text;
  end if;
  if r.vin is null and r.istimara_media_id is null and (
       'vin' = any (v_asked)
       or (r.fulfillment in ('ship', 'local') and public.setting_bool('vin_required_for_delivery', true)
         and exists (
           select 1 from public.request_items i join public.part_types t on t.key = i.item_ref
           where i.request_id = r.id and i.status = 'active' and i.item_type = 'part' and not t.vin_exempt
         ))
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

-- عرض رسوم الشحن بحدود السلة (CART_MAX_LINES وCART_MAX_QUANTITY في src/lib/db/orders/cart.ts): كانت كمية
-- 20000 في نداء واحد تدوّر حلقة الكراتين في القاعدة
create or replace function public.quote_shipping(p_items jsonb, p_city_id text, p_subtotal integer default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if jsonb_typeof(p_items) = 'array' then
    if jsonb_array_length(p_items) > 50 then
      raise exception 'invalid_entry' using errcode = '22023', detail = 'items';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_items) as e
      where jsonb_typeof(e.value -> 'quantity') = 'number' and (e.value ->> 'quantity')::numeric > 20
    ) then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
  end if;
  return public._shipping_quote(p_items, p_city_id, p_subtotal, now());
end
$$;

-- روابط الشحنة تُعرض للعميل روابط تُفتح: https فقط (كان يُقبل أي نص، ومنه javascript:)
alter table public.shipments
  add constraint shipments_tracking_url_https check (tracking_url is null or tracking_url ~* '^https://[^[:space:]]+$'),
  add constraint shipments_label_url_https check (label_url is null or label_url ~* '^https://[^[:space:]]+$'),
  add constraint shipments_pod_url_https check (pod_url is null or pod_url ~* '^https://[^[:space:]]+$');

-- مرجع السعر (prices.item_ref) هو مفتاح القطعة أو الخدمة أو الطقم أو العرض، بلا مفتاح أجنبي. تدوير المفاتيح
-- بصلاحية تعديل الكتالوج كان يربط اسم قطعة بسعر قطعة أخرى بلا لمس جدول الأسعار. المفتاح يغيّره القائد وحده،
-- وصف جديد بمفتاح عليه أسعار (بعد حذف صاحبه) للقائد وحده. تغيير الاسم تحت مفتاحه يبقى تعديل كتالوج وله
-- نسخته في content_versions.
create or replace function public.catalog_key_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  v_new text := to_jsonb(new) ->> tg_argv[1];
begin
  if public.is_end_user() and not public.is_leader() then
    if tg_op = 'UPDATE' then
      if v_new is distinct from (to_jsonb(old) ->> tg_argv[1]) then
        raise exception 'leader_only' using errcode = 'insufficient_privilege', detail = tg_table_name || ' key';
      end if;
    elsif exists (select 1 from public.prices p where p.item_type = tg_argv[0] and p.item_ref = v_new) then
      raise exception 'leader_only' using errcode = 'insufficient_privilege', detail = tg_table_name || ' priced key';
    end if;
  end if;
  return new;
end
$$;

revoke execute on function public.catalog_key_guard() from public, anon, authenticated;
grant execute on function public.catalog_key_guard() to service_role;

create trigger part_types_key_guard before insert or update on public.part_types
  for each row execute function public.catalog_key_guard('part', 'key');
create trigger services_key_guard before insert or update on public.services
  for each row execute function public.catalog_key_guard('labor', 'slug');
create trigger key_sets_key_guard before insert or update on public.key_sets
  for each row execute function public.catalog_key_guard('key_set', 'id');
create trigger tasfiya_offers_key_guard before insert or update on public.tasfiya_offers
  for each row execute function public.catalog_key_guard('tasfiya', 'slug');
