-- وثيقة الصيانة العامة: صور الكشفية «قبل» و«بعد» (docs/brief-v3.0.md §5.3).
-- يحفظ وكيل الطلبات صورة الكشفية في requests.kashfiya بصيغة image_url = 'media:<id>' وتنسخها
-- _issue_maintenance_document إلى maintenance_documents.photos. صفحة /verify/<رمز> عامة، وحاويات الصور خاصة،
-- فتحتاج الصفحة مساراً لكل صورة وثيقتها بلا كشف أي ملف آخر:
--   token_document_photos(رمز): يتحقق من الرمز ويرجع معرّف ومسار الصور المذكورة في photos تلك الوثيقة وحدها،
--   وكلها من نوع document_photo. لا يقبل معرّف صورة من العميل، ولا يرجع حقلاً غير المفتاح والمعرّف والحاوية والمسار.
-- ثم يوقّع الخادم رابطاً قصير المدة (Supabase)، ومحلياً تُقرأ البايتات من جدول media.
create or replace function public.token_document_photos(p_token text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'id', m.id, 'bucket', m.bucket, 'path', m.path) order by p.ord), '[]'::jsonb)
  from public.maintenance_documents d
  cross join lateral (
    select e.value ->> 'key' as key, e.value ->> 'image_url' as image_url, e.ordinality as ord
    from jsonb_array_elements(case when jsonb_typeof(d.photos) = 'array' then d.photos else '[]'::jsonb end)
      with ordinality as e
  ) p
  join public.media m
    on p.image_url ~ '^media:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
   and m.id = substr(p.image_url, 7)::uuid
   and m.kind = 'document_photo'
  where d.token = p_token and length(p_token) between 1 and 200 and p.key in ('before', 'after')
$$;

-- صلاحيات صريحة: الزائر يقرؤها من صفحة الرمز
revoke execute on function public.token_document_photos(text) from public;
grant execute on function public.token_document_photos(text) to anon, authenticated, service_role;
