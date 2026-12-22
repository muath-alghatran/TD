-- مسارات الطلب في الموقع: حمولة المواعيد العامة لحساب «أقرب موعد متاح» بالسعة الفعلية.
-- لا تُرجع أي بيانات عميل: أعداد فقط لكل يوم وموعد ومجموعة خدمة.

-- أعداد الحجوزات القائمة لكل يوم وموعد في مدى لا يتجاوز 62 يوماً. لكل صف: التاريخ والوقت
-- وعدد حجوزات الميزان وعدد حجوزات الكهرباء (الحجز بخدمتين يُعدّ في المجموعتين)
create or replace function public.public_slot_load(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'invalid_range' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'date', to_char(x.day, 'YYYY-MM-DD'), 'time', x.slot, 'alignment', x.alignment, 'electrical', x.electrical
    ) order by x.day, x.slot)
    from (
      select
        coalesce(r.approved_date, r.slot_date) as day,
        coalesce(r.approved_time, r.slot_time) as slot,
        (count(*) filter (where exists (
          select 1 from public.request_services rs join public.services s on s.slug = rs.service_slug
          where rs.request_id = r.id and s.specialty = 'alignment'
        )))::integer as alignment,
        (count(*) filter (where exists (
          select 1 from public.request_services rs join public.services s on s.slug = rs.service_slug
          where rs.request_id = r.id and s.specialty = 'electrical'
        )))::integer as electrical
      from public.requests r
      where r.kind = 'booking' and r.stage <> 'cancelled'
        and coalesce(r.approved_date, r.slot_date) between p_from and p_to
        and coalesce(r.approved_time, r.slot_time) is not null
      group by 1, 2
    ) as x
  ), '[]'::jsonb);
end
$$;

revoke execute on function public.public_slot_load(date, date) from public, anon, authenticated;
grant execute on function public.public_slot_load(date, date) to anon, authenticated, service_role;
