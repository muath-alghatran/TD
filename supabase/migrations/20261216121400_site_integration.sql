-- تكامل الموقع: إعدادات محرك الوعد من القاعدة (برومت v3.0 §6).
-- public_setting تقرأ كل صف is_public في settings، فلا قائمة ثابتة تُعدَّل: يكفي صف عام بمفتاح promise.
-- القيم تطابق DEFAULT_PROMISE_SETTINGS (src/lib/default-promise-settings.ts) وdocs/data/settings.csv.
-- لا يُغيَّر صف موجود (القائد قد عدّله).
insert into public.settings (key, value, is_public)
values (
  'promise',
  '{"hiConf":0.85,"midConf":0.65,"reliableSupplierThreshold":0.55,"reliablePrepDays":2,"specialPrepDays":5,"fitDays":1,"internalStockConfidence":0.99,"weakSupplierBaseConfidence":0.5,"supplyMinDays":3,"supplyMaxDays":4,"supplyConfidence":0.75}'::jsonb,
  true
)
on conflict (key) do nothing;

-- صلاحيات صريحة: الدالة العامة التي يقرأ بها الزائر الإعداد
revoke execute on function public.public_setting(text) from public;
grant execute on function public.public_setting(text) to anon, authenticated, service_role;
