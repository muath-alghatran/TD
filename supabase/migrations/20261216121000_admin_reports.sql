-- لوحة التحكم: الإعدادات (docs/brief-v3.0.md §5.11، للقائد وحده) — دالة واحدة:
--   - settings_save: تكتب مجموعة مفاتيح في جدول settings دفعة واحدة (كلها أو لا شيء)، بقيمها كما هي
--     بما فيها JSON null (نسبة العربون الفارغة، وحد الشحن المجاني المطفأ)، فلا تتحول إلى NULL SQL فتخالف
--     قيد not null كما يحدث لو مُرّرت عبر واجهة الجداول. المفتاح غير الموجود يُرفض (لا مفاتيح مخترعة).
--     محفز التدقيق settings_audit يسجّل كل تغيير بالقيمة قبل وبعد باسم القائد، ومحفز sync_site_from_settings
--     يحدّث جدول site من بيانات المركز والدوام.
-- التقارير بلا دوال: قراءات على الجداول بـRLS (الطلبات والدفعات والشحنات والتقييمات لكل موظف، والطلب
-- المفقود بصلاحية reports، وتكلفة الشحنات للقائد وحده).

create or replace function public.settings_save(p_values jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  v_changed text[] := '{}';
begin
  if not public.is_leader() then
    raise exception 'leader_only' using errcode = '42501', detail = 'settings';
  end if;
  if p_values is null or jsonb_typeof(p_values) <> 'object' or p_values = '{}'::jsonb then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  for r in select e.key as k, e.value as v from jsonb_each(p_values) as e loop
    if not exists (select 1 from public.settings s where s.key = r.k) then
      raise exception 'unknown_setting' using errcode = '22023', detail = r.k;
    end if;
    update public.settings s set value = r.v, updated_by = auth.uid() where s.key = r.k;
    v_changed := v_changed || r.k;
  end loop;
  return to_jsonb(v_changed);
end
$$;

-- ===================================================================================
-- صلاحيات التنفيذ (نمط 20261216100800_rls.sql): لا شيء للزائر، والدالة تفحص القائد بنفسها
-- ===================================================================================

revoke execute on function public.settings_save(jsonb) from public, anon, authenticated;
grant execute on function public.settings_save(jsonb) to authenticated, service_role;
