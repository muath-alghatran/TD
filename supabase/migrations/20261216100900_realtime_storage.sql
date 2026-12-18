-- Realtime لصندوق الطلبات وحاويات التخزين الخاصة (docs/brief-v3.0.md §3). محروس بـ IF EXISTS
-- ليعمل على Supabase وعلى قاعدة الاختبار المحلية.
--
-- Realtime على requests وحده (بلا أعمدة تكلفة)، وسياسة requests_select تقصره على الموظفين وعلى
-- العميل لطلباته. التكاليف في جداول مستقلة لا تُنشر (الملحق ب 8).

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'requests'
     ) then
    execute 'alter publication supabase_realtime add table public.requests';
  end if;
exception when insufficient_privilege then
  -- يُفعَّل من لوحة Supabase (Database ← Publications) إن لم تسمح الصلاحية
  raise warning 'realtime publication skipped: %', sqlerrm;
end
$$;

-- الحاويات خاصة بروابط موقّعة:
--   catalog: صور الكتالوج والمحتوى — يكتبها الموظفون، وتُقرأ للعامة بروابط موقّعة من الخادم
--   customer: ما يرفعه العميل (الاستمارة والتقييم والإرجاع والتلف) في مجلد باسم معرّفه
--   shipping: صور القطعة والكرتون ووزنه — بصلاحية الشحن
--   leader: فواتير الموردين — للقائد وحده (القرار 13)
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('catalog', 'catalog', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
    ('customer', 'customer', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
    ('shipping', 'shipping', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
    ('leader', 'leader', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
  on conflict (id) do nothing;

  -- سياسات storage.objects تُنشأ مرة واحدة
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'td_catalog_read') then
    return;
  end if;

  execute $p$create policy td_catalog_read on storage.objects for select to anon, authenticated
    using (bucket_id = 'catalog')$p$;
  execute $p$create policy td_catalog_write on storage.objects for insert to authenticated
    with check (bucket_id = 'catalog' and (public.has_permission('edit_catalog') or public.has_permission('edit_content')))$p$;
  execute $p$create policy td_catalog_update on storage.objects for update to authenticated
    using (bucket_id = 'catalog' and (public.has_permission('edit_catalog') or public.has_permission('edit_content')))$p$;
  execute $p$create policy td_catalog_delete on storage.objects for delete to authenticated
    using (bucket_id = 'catalog' and public.is_leader())$p$;

  execute $p$create policy td_customer_read on storage.objects for select to authenticated
    using (bucket_id = 'customer' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()))$p$;
  execute $p$create policy td_customer_write on storage.objects for insert to authenticated
    with check (bucket_id = 'customer' and (storage.foldername(name))[1] = auth.uid()::text)$p$;

  execute $p$create policy td_shipping_read on storage.objects for select to authenticated
    using (bucket_id = 'shipping' and public.is_staff())$p$;
  execute $p$create policy td_shipping_write on storage.objects for insert to authenticated
    with check (bucket_id = 'shipping' and public.has_permission('ship'))$p$;

  execute $p$create policy td_leader_all on storage.objects for all to authenticated
    using (bucket_id = 'leader' and public.is_leader())
    with check (bucket_id = 'leader' and public.is_leader())$p$;
exception when insufficient_privilege then
  -- لا يوقف الترحيلات كلها: الحاويات وسياساتها تُضبط من لوحة Supabase (Storage) إن لم تسمح الصلاحية
  raise warning 'storage buckets or policies skipped: %', sqlerrm;
end
$$;
