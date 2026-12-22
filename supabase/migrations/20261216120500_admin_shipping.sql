-- لوحة التحكم: الشحن (docs/brief-v3.0.md §5.5، والملحق ب 5.7 و8 و10.9). فوق ما في 20261216100700:
--   - inventory_receive: استلام شحنة التموين بالعدّ — يزيد qty_hail ويسجّل حركة restock_receive لكل سطر،
--     كله أو لا شيء (RLS على inventory_moves لا يسمح بتحديث الكمية والحركة معاً من العميل).
--   - inventory_adjust: تصحيح كمية حائل بعد الجرد (حركة adjust بالفرق)، ولا ينزل عن المحجوز.
--   - return_progress: تقدّم طلب الإرجاع بعد الموافقة (استلام، فحص عند الوصول بنتيجة من أربع، ومن يتحمل
--     الشحن، ومصير القطعة). جدول returns يكتبه من يملك approve أو refund، وهذه الدالة لمن يملك ship أو approve.
--   - carrier_claims + carrier_claim_save: سجل مطالبة الناقل (تلف أو فقد) بالمبلغ المطالَب والمسترد؛
--     مهلتها تُحسب في الواجهة من بطاقة الناقل (فارغة حتى يعبّيها المالك).

-- ===================================================================================
-- مطالبات الناقل
-- ===================================================================================

create table public.carrier_claims (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  return_id uuid references public.returns (id) on delete set null,
  kind text not null check (kind in ('damage', 'loss')),
  status text not null default 'open' check (status in ('open', 'accepted', 'partial', 'rejected', 'closed')),
  -- بالهللة
  claimed_amount integer check (claimed_amount >= 0),
  recovered_amount integer check (recovered_amount >= 0),
  -- آخر موعد للمطالبة (يحسبه التطبيق من مهلة بطاقة الناقل عند الفتح)، وفارغ إن لم تُعبَّ البطاقة
  deadline_at timestamptz,
  note text check (note is null or length(note) <= 500),
  opened_by uuid references public.staff (id) on delete set null,
  opened_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index carrier_claims_shipment on public.carrier_claims (shipment_id);
create trigger carrier_claims_updated_at before update on public.carrier_claims
  for each row execute function public.set_updated_at();
create trigger carrier_claims_audit after insert or update or delete on public.carrier_claims
  for each row execute function public.audit_row('id');

alter table public.carrier_claims enable row level security;
revoke all on public.carrier_claims from public, anon, authenticated;
grant select on public.carrier_claims to authenticated;
grant all on public.carrier_claims to service_role;
create policy carrier_claims_select on public.carrier_claims for select to authenticated
  using ((select public.has_permission('ship')));

-- p_data: {kind, return_id, claimed_amount, recovered_amount, status, deadline_at, note}
create or replace function public.carrier_claim_save(p_claim uuid, p_shipment uuid, p_data jsonb)
returns public.carrier_claims
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c public.carrier_claims;
  v_kind text;
  v_status text;
  v_claimed integer;
  v_recovered integer;
begin
  if not public.has_permission('ship') then
    raise exception 'forbidden' using errcode = '42501', detail = 'ship';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_entry' using errcode = '22023';
  end if;
  v_status := nullif(p_data ->> 'status', '');
  if v_status is not null and v_status not in ('open', 'accepted', 'partial', 'rejected', 'closed') then
    raise exception 'invalid_entry' using errcode = '22023', detail = 'status';
  end if;
  if (p_data ? 'claimed_amount' and coalesce(p_data ->> 'claimed_amount', '0') !~ '^[0-9]+$')
     or (p_data ? 'recovered_amount' and coalesce(p_data ->> 'recovered_amount', '0') !~ '^[0-9]+$') then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if p_claim is null then
    v_kind := p_data ->> 'kind';
    if v_kind is null or v_kind not in ('damage', 'loss') then
      raise exception 'invalid_entry' using errcode = '22023', detail = 'kind';
    end if;
    if p_shipment is null or not exists (select 1 from public.shipments s where s.id = p_shipment) then
      raise exception 'not_found' using errcode = 'PT404', detail = 'shipment';
    end if;
    insert into public.carrier_claims (shipment_id, return_id, kind, status, claimed_amount, recovered_amount, deadline_at, note, opened_by)
    values (p_shipment, nullif(p_data ->> 'return_id', '')::uuid, v_kind, coalesce(v_status, 'open'),
      nullif(p_data ->> 'claimed_amount', '')::integer, nullif(p_data ->> 'recovered_amount', '')::integer,
      nullif(p_data ->> 'deadline_at', '')::timestamptz, nullif(btrim(p_data ->> 'note'), ''), auth.uid())
    returning * into c;
    return c;
  end if;
  select * into c from public.carrier_claims where id = p_claim for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'claim';
  end if;
  v_claimed := case when p_data ? 'claimed_amount' then nullif(p_data ->> 'claimed_amount', '')::integer else c.claimed_amount end;
  v_recovered := case when p_data ? 'recovered_amount' then nullif(p_data ->> 'recovered_amount', '')::integer else c.recovered_amount end;
  update public.carrier_claims set
    status = coalesce(v_status, status),
    claimed_amount = v_claimed,
    recovered_amount = v_recovered,
    note = case when p_data ? 'note' then nullif(btrim(p_data ->> 'note'), '') else note end
  where id = c.id returning * into c;
  return c;
end
$$;

-- ===================================================================================
-- المخزون
-- ===================================================================================

-- p_lines: [{inventory_id, qty}] — الكمية المعدودة فعلاً عند الاستلام. p_shipment شحنة التموين إن وُجدت
create or replace function public.inventory_receive(p_lines jsonb, p_shipment uuid default null)
returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_line jsonb;
  v_id uuid;
  v_qty integer;
  v_n integer := 0;
begin
  if not public.has_permission('ship') then
    raise exception 'forbidden' using errcode = '42501', detail = 'ship';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 200 then
    raise exception 'items_required' using errcode = '22023';
  end if;
  if p_shipment is not null and not exists (select 1 from public.shipments s where s.id = p_shipment and s.kind = 'restock') then
    raise exception 'not_found' using errcode = 'PT404', detail = 'shipment';
  end if;
  for v_line in select value from jsonb_array_elements(p_lines) loop
    if coalesce(v_line ->> 'qty', '') !~ '^[0-9]{1,6}$' or (v_line ->> 'qty')::integer <= 0 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_id := nullif(v_line ->> 'inventory_id', '')::uuid;
    v_qty := (v_line ->> 'qty')::integer;
    update public.inventory set qty_hail = qty_hail + v_qty where id = v_id;
    if not found then
      raise exception 'not_found' using errcode = 'PT404', detail = 'inventory';
    end if;
    insert into public.inventory_moves (inventory_id, qty, reason, shipment_id, actor)
    values (v_id, v_qty, 'restock_receive', p_shipment, auth.uid());
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$$;

-- الكمية الجديدة لحائل بعد الجرد. تُسجَّل حركة adjust بالفرق، ولا تنزل عن المحجوز
create or replace function public.inventory_adjust(p_inventory uuid, p_qty integer)
returns public.inventory
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  i public.inventory;
  v_old integer;
begin
  if not public.has_permission('ship') then
    raise exception 'forbidden' using errcode = '42501', detail = 'ship';
  end if;
  if p_qty is null or p_qty < 0 or p_qty > 1000000 then
    raise exception 'invalid_quantity' using errcode = '22023';
  end if;
  select * into i from public.inventory where id = p_inventory for update;
  if not found then
    raise exception 'not_found' using errcode = 'PT404', detail = 'inventory';
  end if;
  if p_qty < i.qty_reserved then
    raise exception 'insufficient_stock' using errcode = '22023', detail = 'reserved';
  end if;
  if p_qty <> i.qty_hail then
    v_old := i.qty_hail;
    update public.inventory set qty_hail = p_qty where id = i.id returning * into i;
    insert into public.inventory_moves (inventory_id, qty, reason, actor)
    values (i.id, p_qty - v_old, 'adjust', auth.uid());
  end if;
  return i;
end
$$;

-- ===================================================================================
-- الإرجاع: ما بعد الموافقة
-- ===================================================================================

-- p_data: {status: received|inspected, shipping_borne_by, inspection_result, part_fate, return_shipment_id}
-- الفحص يشترط نتيجة من الأربع ومن يتحمل الشحن. الاسترداد المالي له صلاحيته ودالته (refund_payment)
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
  if v_status = 'inspected' and (v_result is null or coalesce(v_borne, x.shipping_borne_by) is null) then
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

-- ===================================================================================
-- صلاحيات التنفيذ (نمط 20261216100800_rls.sql): صريحة، ولا شيء للزائر
-- ===================================================================================

revoke execute on function
  public.carrier_claim_save(uuid, uuid, jsonb),
  public.inventory_receive(jsonb, uuid),
  public.inventory_adjust(uuid, integer),
  public.return_progress(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.carrier_claim_save(uuid, uuid, jsonb),
  public.inventory_receive(jsonb, uuid),
  public.inventory_adjust(uuid, integer),
  public.return_progress(uuid, jsonb)
to authenticated, service_role;
