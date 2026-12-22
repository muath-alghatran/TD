-- مسار القطع في الموقع: توفر مخزون حائل للعميل (برومت v3.0 §4.4 والملحق ب 5.1).
-- المخزون يقرؤه الموظفون وحدهم (RLS)، فالمصدر المرجّح في الوعد كان «غير معروف». هذه الدالة العامة ترجع
-- متوفر أو لا فقط لكل قطعة وجودة لها صف في المخزون: بلا كميات ولا تكلفة ولا مرجع.

-- p_keys: [{"part": "alternator", "grade": "agency"}]. الناتج: {"alternator|agency": true}. القطعة بلا صف
-- مخزون تغيب من الناتج (غير معروف). المتوفر: صف متاح فيه كمية غير محجوزة.
create or replace function public.part_hail_stock(p_keys jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_keys is null or jsonb_typeof(p_keys) <> 'array' or jsonb_array_length(p_keys) > 100 then
    raise exception 'invalid_entry' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_object_agg(k.part || '|' || k.grade, s.in_stock)
    from (
      select distinct e ->> 'part' as part, e ->> 'grade' as grade
      from jsonb_array_elements(p_keys) as e
      where jsonb_typeof(e) = 'object' and e ->> 'part' is not null and e ->> 'grade' is not null
    ) as k
    cross join lateral (
      select bool_or(i.available and i.qty_hail - i.qty_reserved > 0) as in_stock, count(*) as n
      from public.inventory i
      where i.part_key = k.part and i.grade = k.grade
    ) as s
    where s.n > 0
  ), '{}'::jsonb);
end
$$;

revoke execute on function public.part_hail_stock(jsonb) from public, anon, authenticated;
grant execute on function public.part_hail_stock(jsonb) to anon, authenticated, service_role;
