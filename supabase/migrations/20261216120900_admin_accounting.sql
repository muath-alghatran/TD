-- لوحة التحكم: المحاسبة المبسطة (docs/brief-v3.0.md §5.8، والقرار 14، والملحق ب 9.2). فوق ما في
-- 20261216100400 و20261216100600:
--   - payments.reconciled_*: علامة «طوبق» لمرجع الرابط اليدوي يضعها القائد بعد مطابقته مع كشف المزوّد.
--   - cash_day_system: ما يحسبه النظام من كاش المشرف في يوم (قبل الإرسال).
--   - cash_closing_submit: المشرف يرسل المعدود مقابل النظام (يُعاد قبل اعتماد القائد فقط).
--   - cash_closing_approve: القائد يعتمد الإغلاق ويثبّت رقم النظام لحظة الاعتماد.
--   - payment_reconcile: القائد يضع علامة «طوبق» أو يزيلها.
--   - profit_report: الربح التقديري للقائد وحده من جداول التكلفة المستقلة.

alter table public.payments
  add column reconciled_at timestamptz,
  add column reconciled_by uuid references public.staff (id) on delete set null;

-- ===================================================================================
-- الكاش اليومي
-- ===================================================================================

-- كاش موظف في يوم بتوقيت الرياض: دفعات ناقص مستردات. المشرف يرى كاشه، والقائد يرى كاش أي موظف
create or replace function public.cash_day_system(p_day date, p_staff uuid default null) returns integer
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_staff uuid := coalesce(p_staff, auth.uid());
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_staff is distinct from auth.uid() and not public.is_leader() then
    raise exception 'forbidden' using errcode = '42501', detail = 'leader';
  end if;
  return coalesce((
    select sum(case p.kind when 'payment' then p.amount else -p.amount end)
    from public.payments p
    where p.actor = v_staff and p.method = 'cash' and public.riyadh_date(p.at) = p_day
  ), 0)::integer;
end
$$;

create or replace function public.cash_closing_submit(p_day date, p_counted integer, p_note text default null)
returns public.cash_closings
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_role text;
  v_row public.cash_closings;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select s.role into v_role from public.staff s where s.id = auth.uid();
  if v_role not in ('leader', 'supervisor') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_day is null or p_day > public.riyadh_date(now()) then
    raise exception 'invalid_day' using errcode = '22023';
  end if;
  if p_counted is null or p_counted < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_note is not null and length(v_note) > 500 then
    raise exception 'invalid_entry' using errcode = '22023';
  end if;
  select * into v_row from public.cash_closings where staff_id = auth.uid() and day = p_day for update;
  if found then
    if v_row.status = 'approved' then
      raise exception 'closing_approved';
    end if;
    -- يُعاد حساب النظام عند كل إرسال (المحفّز يحسبه عند تغيّر المعدود فقط)
    update public.cash_closings
      set counted = p_counted,
          note = v_note,
          system = coalesce((
            select sum(case p.kind when 'payment' then p.amount else -p.amount end)
            from public.payments p
            where p.actor = auth.uid() and p.method = 'cash' and public.riyadh_date(p.at) = p_day
          ), 0),
          at = now()
      where id = v_row.id returning * into v_row;
  else
    insert into public.cash_closings (staff_id, day, counted, note)
    values (auth.uid(), p_day, p_counted, v_note) returning * into v_row;
  end if;
  perform public.log_activity('cash.closing_submit', 'cash_closings', v_row.id::text, null,
    jsonb_build_object('day', p_day, 'counted', v_row.counted, 'system', v_row.system));
  return v_row;
end
$$;

create or replace function public.cash_closing_approve(p_closing uuid) returns public.cash_closings
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row public.cash_closings;
  v_system integer;
begin
  if not public.is_leader() then
    raise exception 'leader_only' using errcode = '42501';
  end if;
  select * into v_row from public.cash_closings where id = p_closing for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'cash_closing';
  end if;
  if v_row.status = 'approved' then
    raise exception 'closing_approved';
  end if;
  -- يُثبَّت رقم النظام لحظة الاعتماد (قد تُسجَّل دفعة بعد الإرسال)
  select coalesce(sum(case p.kind when 'payment' then p.amount else -p.amount end), 0)::integer into v_system
  from public.payments p
  where p.actor = v_row.staff_id and p.method = 'cash' and public.riyadh_date(p.at) = v_row.day;
  update public.cash_closings set status = 'approved', approved_by = auth.uid(), system = v_system
  where id = v_row.id returning * into v_row;
  perform public.log_activity('cash.closing_approve', 'cash_closings', v_row.id::text, null,
    jsonb_build_object('day', v_row.day, 'staff_id', v_row.staff_id, 'counted', v_row.counted, 'system', v_row.system));
  return v_row;
end
$$;

-- ===================================================================================
-- مطابقة مراجع الرابط اليدوي
-- ===================================================================================

create or replace function public.payment_reconcile(p_payment uuid, p_matched boolean default true)
returns public.payments
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.payments;
begin
  if not public.is_leader() then
    raise exception 'leader_only' using errcode = '42501';
  end if;
  select * into v from public.payments where id = p_payment for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'payment';
  end if;
  if v.method <> 'manual_link' then
    raise exception 'invalid_entry' using errcode = '22023';
  end if;
  update public.payments
    set reconciled_at = case when coalesce(p_matched, true) then now() end,
        reconciled_by = case when coalesce(p_matched, true) then auth.uid() end
  where id = v.id returning * into v;
  perform public.log_activity('payment.reconcile', 'payments', v.id::text, null,
    jsonb_build_object('matched', coalesce(p_matched, true), 'reference', v.reference));
  return v;
end
$$;

-- ===================================================================================
-- الربح التقديري (القائد وحده)
-- ===================================================================================

-- الطلبات المدفوعة (paid_at بتوقيت الرياض ضمن المدى): المبيعات = صافي الدفعات (دفعات ناقص مستردات)،
-- وتكلفة الشراء = سعر الشراء المسجّل × الكمية للبنود النشطة، والشحن = تكلفة شحنات الطلب. بند قطعة
-- بلا سعر شراء مسجّل لا يدخل في التكلفة ويُعدّ في missing_cost لينتبه القائد (التقدير أعلى من الواقع)
create or replace function public.profit_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_rows jsonb;
begin
  if not public.is_leader() then
    raise exception 'leader_only' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 400 then
    raise exception 'invalid_range' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(x order by x.paid_day, x.code), '[]') into v_rows
  from (
    select
      r.id as request_id,
      r.code,
      public.riyadh_date(r.paid_at) as paid_day,
      coalesce((select sum(case p.kind when 'payment' then p.amount else -p.amount end)
                from public.payments p where p.request_id = r.id), 0)::integer as sales,
      coalesce((select sum(c.purchase_cost * i.quantity)
                from public.request_items i join public.request_item_costs c on c.request_item_id = i.id
                where i.request_id = r.id and i.status = 'active' and c.purchase_cost is not null), 0)::integer as purchase_cost,
      coalesce((select sum(sc.cost) from public.shipments s join public.shipment_costs sc on sc.shipment_id = s.id
                where s.request_id = r.id), 0)::integer as shipping_cost,
      (select count(*) from public.request_items i
        left join public.request_item_costs c on c.request_item_id = i.id
        where i.request_id = r.id and i.status = 'active' and i.item_type = 'part' and c.purchase_cost is null)::integer as missing_cost
    from public.requests r
    where r.paid_at is not null
      and r.payment_status in ('paid', 'partially_refunded', 'refunded')
      and public.riyadh_date(r.paid_at) between p_from and p_to
  ) x;
  return jsonb_build_object('from', p_from, 'to', p_to, 'rows', v_rows);
end
$$;

-- ===================================================================================
-- صلاحيات التنفيذ (نمط 20261216100800_rls.sql): صريحة، ولا شيء للزائر
-- ===================================================================================

revoke execute on function
  public.cash_day_system(date, uuid),
  public.cash_closing_submit(date, integer, text),
  public.cash_closing_approve(uuid),
  public.payment_reconcile(uuid, boolean),
  public.profit_report(date, date)
from public, anon, authenticated;

grant execute on function
  public.cash_day_system(date, uuid),
  public.cash_closing_submit(date, integer, text),
  public.cash_closing_approve(uuid),
  public.payment_reconcile(uuid, boolean),
  public.profit_report(date, date)
to authenticated, service_role;
