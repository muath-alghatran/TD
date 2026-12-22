-- إصلاحات التحقق الخصمي بعد تقوية الأمان (docs/decisions.md القرارات 369 و370 و371، docs/report-v3.0.md §9).
--
-- 1) الإرجاع بلا قرار: ترحيل التقوية أغلق الكتابة المباشرة على returns، ولم تكن هناك دالة تنقل الطلب من
--    «بانتظار القرار»، فكل إرجاع جديد يقف عندها. القرار والاسترداد والإغلاق دوال بصلاحياتها.
-- 2) رقم العملية المكرر: الفهرس كان يقارن النص كما كُتب، فـ«ref-1» و«REF-1» أو حرف غير مرئي يمرّان.
-- 3) قفل دخول الموظف كان يفرّق بين اسم موجود وغير موجود (الأول يُقفل بعد 5 محاولات والثاني لا).

-- ===================================================================================
-- 1) قرار الإرجاع، واسترداده، وإغلاقه (الملحق ب 5.7 و6.2)
-- ===================================================================================

-- نص القرار يقرؤه العميل في «طلباتي» (سبب الرفض أو الإغلاق، أو تعليمات الإرسال عند الموافقة)
alter table public.returns
  add column decision_note text check (decision_note is null or length(decision_note) <= 500),
  add column decided_at timestamptz;

-- طلب الإرجاع يفتح علامة «تحتاج تدخل» على طلبه (submit_return). تُمسح حين لا يبقى للطلب إرجاع مفتوح:
-- بعد الرفض أو الاسترداد أو الإغلاق. الموافقة لا تمسحها لأن الاستلام والفحص ما زالا مطلوبين.
create or replace function public._return_attention_done(p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.requests set needs_attention = null
  where id = p_request
    and needs_attention like 'return\_%'
    and not exists (
      select 1 from public.returns x
      where x.request_id = p_request and x.status in ('submitted', 'approved', 'received', 'inspected')
    );
end
$$;

-- الموافقة والرفض من «بانتظار القرار»، والإغلاق بلا استرداد مما بعد الموافقة. بصلاحية الاعتماد.
-- الرفض والإغلاق بسبب مكتوب. ومن يتحمل شحن العدول يقرره القائد وحده (الملحق ب 6.2).
create or replace function public.return_decide(
  p_return uuid,
  p_decision text,
  p_note text default null,
  p_shipping_borne_by text default null
) returns public.returns
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  x public.returns;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_borne text := nullif(btrim(coalesce(p_shipping_borne_by, '')), '');
begin
  if not public.has_permission('approve') then
    raise exception 'forbidden' using errcode = '42501', detail = 'approve';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected', 'closed') then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'decision';
  end if;
  if v_borne is not null and v_borne not in ('customer', 'centre') then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'shipping_borne_by';
  end if;
  if length(v_note) > 500 then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'note';
  end if;
  select * into x from public.returns where id = p_return for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'return';
  end if;
  if (p_decision in ('approved', 'rejected') and x.status <> 'submitted')
     or (p_decision = 'closed' and x.status not in ('approved', 'received', 'inspected')) then
    raise exception 'stage_mismatch' using detail = x.status;
  end if;
  if p_decision in ('rejected', 'closed') and v_note is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_borne is not null and x.type = 'withdrawal' and not public.is_leader() then
    raise exception 'leader_only' using errcode = '42501', detail = 'shipping_borne_by';
  end if;
  update public.returns set
    status = p_decision,
    decision_note = coalesce(v_note, decision_note),
    shipping_borne_by = coalesce(v_borne, shipping_borne_by),
    decided_by = auth.uid(),
    decided_at = now()
  where id = x.id returning * into x;
  perform public._request_event(x.request_id, 'edit', null, null,
    jsonb_build_object('return_id', x.id, 'receipt_number', x.receipt_number, 'return_status', x.status), 'staff');
  perform public._return_attention_done(x.request_id);
  return x;
end
$$;

-- استرداد الإرجاع: يسجّل الاسترداد على الطلب بدالته (refund_payment: بصلاحية الاسترداد، ولا يتجاوز المدفوع)
-- وينقل الإرجاع إلى «تم الاسترداد» في معاملة واحدة. بعد الفحص لمن يملك الاسترداد، وللقائد وحده:
-- العدول (يقرر مبلغه ومن يتحمل شحنه، الملحق ب 6.2)، و«تعويض بلا إرجاع» قبل الفحص (الملحق ب 5.7)،
-- والقطعة المرفوضة بالفحص لأنها مركّبة أو مستعملة.
create or replace function public.return_refund(
  p_return uuid,
  p_amount integer,
  p_method text default 'cash',
  p_reference text default null,
  p_shipping_borne_by text default null
) returns public.returns
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  x public.returns;
  v_borne text := nullif(btrim(coalesce(p_shipping_borne_by, '')), '');
begin
  if not public.has_permission('refund') then
    raise exception 'forbidden' using errcode = '42501', detail = 'refund';
  end if;
  if v_borne is not null and v_borne not in ('customer', 'centre') then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'shipping_borne_by';
  end if;
  select * into x from public.returns where id = p_return for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'return';
  end if;
  if x.status not in ('approved', 'received', 'inspected') then
    raise exception 'stage_mismatch' using detail = x.status;
  end if;
  if not public.is_leader() then
    if x.type = 'withdrawal' then
      raise exception 'leader_only' using errcode = '42501', detail = 'withdrawal';
    elsif x.status <> 'inspected' then
      raise exception 'leader_only' using errcode = '42501', detail = 'refund_without_return';
    elsif x.inspection_result = 'installed_reject' then
      raise exception 'leader_only' using errcode = '42501', detail = 'installed_reject';
    elsif v_borne is not null and v_borne is distinct from x.shipping_borne_by then
      raise exception 'leader_only' using errcode = '42501', detail = 'shipping_borne_by';
    end if;
  end if;
  perform public.refund_payment(x.request_id, p_amount, 'إرجاع ' || x.receipt_number, p_method, p_reference);
  update public.returns set
    status = 'refunded',
    refund_amount = p_amount,
    shipping_borne_by = coalesce(v_borne, shipping_borne_by)
  where id = x.id returning * into x;
  perform public._request_event(x.request_id, 'edit', null, null,
    jsonb_build_object('return_id', x.id, 'receipt_number', x.receipt_number, 'return_status', x.status, 'amount', p_amount), 'staff');
  perform public._return_attention_done(x.request_id);
  return x;
end
$$;

-- الاستلام والفحص (كما في 20261216120500) مع قاعدة العدول: من يتحمل شحنه يكتبه القائد وحده، فالفحص لا
-- يشترطه في العدول (يكتبه القائد عند الاسترداد)، ويشترطه في غيره كما كان. والفحص المسجَّل يصححه القائد وحده.
create or replace function public.return_progress(p_return uuid, p_data jsonb) returns public.returns
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  x public.returns;
  v_status text := nullif(p_data ->> 'status', '');
  v_borne text := coalesce(nullif(p_data ->> 'shipping_borne_by', ''), null);
  v_result text := nullif(p_data ->> 'inspection_result', '');
begin
  if not (public.has_permission('ship') or public.has_permission('approve')) then
    raise exception 'forbidden' using errcode = '42501', detail = 'ship';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_entry' using errcode = '22023';
  end if;
  select * into x from public.returns where id = p_return for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'return';
  end if;
  if v_status is not null and v_status not in ('received', 'inspected') then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'status';
  end if;
  if v_borne is not null and v_borne not in ('customer', 'centre') then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'shipping_borne_by';
  end if;
  if v_result is not null and v_result not in ('restock', 'supplier_claim', 'installed_reject', 'transit_damaged') then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'inspection_result';
  end if;
  if x.status not in ('approved', 'received', 'inspected') then
    raise exception 'stage_mismatch' using detail = x.status;
  end if;
  if v_borne is not null and x.type = 'withdrawal' and v_borne is distinct from x.shipping_borne_by and not public.is_leader() then
    raise exception 'leader_only' using errcode = '42501', detail = 'shipping_borne_by';
  end if;
  -- المفحوص لا يرجع «وصلت القطعة». وبعد تسجيل الفحص لا يغيّر نتيجته ولا من يتحمل الشحن إلا القائد: استرداد
  -- القطعة المرفوضة بالفحص ومن يتحمل الشحن يُحكمان من هذين الحقلين (return_refund)، وتعديلهما كان يتخطى القيدين
  if x.status = 'inspected' and v_status = 'received' then
    raise exception 'stage_mismatch' using detail = x.status;
  end if;
  if x.status = 'inspected' and not public.is_leader()
     and ((v_result is not null and v_result is distinct from x.inspection_result)
       or (v_borne is not null and v_borne is distinct from x.shipping_borne_by)) then
    raise exception 'leader_only' using errcode = '42501', detail = 'inspection';
  end if;
  if v_status = 'inspected'
     and (v_result is null or (x.type <> 'withdrawal' and coalesce(v_borne, x.shipping_borne_by) is null)) then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'inspection';
  end if;
  update public.returns set
    status = coalesce(v_status, status),
    shipping_borne_by = coalesce(v_borne, shipping_borne_by),
    inspection_result = coalesce(v_result, inspection_result),
    part_fate = case when p_data ? 'part_fate' then nullif(btrim(p_data ->> 'part_fate'), '') else part_fate end,
    return_shipment_id = case when p_data ? 'return_shipment_id' then nullif(p_data ->> 'return_shipment_id', '')::uuid else return_shipment_id end,
    decided_by = coalesce(decided_by, auth.uid())
  where id = x.id returning * into x;
  return x;
end
$$;

revoke execute on function
  public._return_attention_done(uuid),
  public.return_decide(uuid, text, text, text),
  public.return_refund(uuid, integer, text, text, text)
from public, anon, authenticated;
grant execute on function public._return_attention_done(uuid) to service_role;
grant execute on function
  public.return_decide(uuid, text, text, text),
  public.return_refund(uuid, integer, text, text, text)
to authenticated, service_role;

-- ===================================================================================
-- 2) رقم العملية: يُنظَّف عند الكتابة، ويُقارن بمفتاحه المطبَّع
-- ===================================================================================

-- الحروف مكتوبة بأرقامها لا بأصناف [:space:] و[:cntrl:]: الصنفان يتبعان إعداد لغة القاعدة، وفي إعداد C لا
-- يريان غير ASCII، فتمر المسافة غير المنكسرة (U+00A0) والمسافة الضيقة وأمثالهما من نسخ رقم العملية ولصقه.

-- ما يُحفظ: بلا حروف لا تُرى (التحكم، وعلامات الاتجاه والربط، ومحددات التنويع)، وبلا فراغ في الطرفين
create or replace function public.payment_reference_clean(p_reference text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(regexp_replace(
    regexp_replace(coalesce(p_reference, ''), '[\u0001-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB]', '', 'g'),
    '^[\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+|[\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+$', '', 'g'), '')
$$;

-- مفتاح المقارنة: المحفوظ بلا أي فراغ، بحروف كبيرة وأرقام لاتينية
create or replace function public.payment_reference_key(p_reference text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(upper(translate(
    regexp_replace(coalesce(public.payment_reference_clean(p_reference), ''), '[\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]', '', 'g'),
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')), '')
$$;

-- الحرف غير المرئي يُحذف قبل الحفظ: مرجع كله حروف غير مرئية ليس مرجعاً، ورابط الدفع اليدوي يشترط مرجعاً
create or replace function public.payments_clean_reference() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.reference := public.payment_reference_clean(new.reference);
  if new.reference is null and new.kind = 'payment' and new.method = 'manual_link' then
    raise exception 'reference_required' using errcode = '22023';
  end if;
  return new;
end
$$;

create trigger payments_clean_reference before insert or update of reference on public.payments
  for each row execute function public.payments_clean_reference();

drop index public.payments_reference_unique;
create unique index payments_reference_unique
  on public.payments (kind, method, public.payment_reference_key(reference))
  where reference is not null;

revoke execute on function public.payment_reference_clean(text), public.payment_reference_key(text), public.payments_clean_reference()
from public, anon, authenticated;
grant execute on function public.payment_reference_clean(text), public.payment_reference_key(text), public.payments_clean_reference()
to service_role;

-- ===================================================================================
-- 3) قفل الدخول: الاسم غير الموجود يُعدّ ويُقفل مثل الموجود
-- ===================================================================================

-- عدّاد الأسماء التي لا حساب لها: نفس عدّ staff وقفله، فلا يكشف القفل أي اسم موجود. للخادم وحده.
create table public.staff_login_locks (
  username text primary key check (username ~ '^[a-z0-9._-]{3,32}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.staff_login_locks enable row level security;
revoke all on public.staff_login_locks from public, anon, authenticated;
grant all on public.staff_login_locks to service_role;

create or replace function public.staff_login_failed(p_username text, p_user_agent text default null, p_ip text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.staff;
  v_name text := lower(btrim(coalesce(p_username, '')));
  v_locked timestamptz;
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
    v_locked := s.locked_until;
  elsif v_name ~ '^[a-z0-9._-]{3,32}$' then
    insert into public.staff_login_locks as l (username, failed_attempts)
    values (v_name, 1)
    on conflict (username) do update set
      failed_attempts = case when l.locked_until is not null and l.locked_until <= now() then 1 else l.failed_attempts + 1 end,
      locked_until = case
        when (case when l.locked_until is not null and l.locked_until <= now() then 1 else l.failed_attempts + 1 end) >= 5
          then now() + interval '15 minutes'
        when l.locked_until is not null and l.locked_until <= now() then null
        else l.locked_until
      end,
      updated_at = now()
    returning l.locked_until into v_locked;
    if random() < 0.02 then
      delete from public.staff_login_locks where updated_at < now() - interval '1 day';
    end if;
  end if;
  insert into public.staff_logins (staff_id, username, user_agent, ip, success)
  values (s.id, left(v_name, 40), left(p_user_agent, 300), left(p_ip, 60), false);
  return jsonb_build_object('locked_until', case when v_locked > now() then v_locked end);
end
$$;

create or replace function public.staff_login_status(p_username text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with n as (select lower(btrim(coalesce(p_username, ''))) as name)
  select jsonb_build_object('locked_until', case
    when exists (select 1 from public.staff s, n where s.username = n.name)
      then (select case when s.locked_until > now() then s.locked_until end from public.staff s, n where s.username = n.name)
    else (select case when l.locked_until > now() then l.locked_until end from public.staff_login_locks l, n where l.username = n.name)
  end)
$$;

revoke execute on function public.staff_login_failed(text, text, text) from public, anon, authenticated;
revoke execute on function public.staff_login_status(text) from public, anon, authenticated;
grant execute on function public.staff_login_failed(text, text, text), public.staff_login_status(text) to service_role;
