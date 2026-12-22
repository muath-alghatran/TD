-- ما بعد الطلب (برومت v3.0 §4.1): العميل يعرف عدد كراتين شحنته من «طلباتي» لتأكيد وصولها («وصلت سليمة؟
-- كرتونان»). صفوف الكراتين كانت للموظفين وحدهم، فيُسمح لصاحب الطلب بقراءة كراتين شحنات طلبه فقط.
-- الجدول نفسه ممنوح للمصادقين (grant select في rls) فلا منح جديد، والسياسة تضيف حق القراءة لصاحب الطلب.
create policy shipment_packages_owner_select on public.shipment_packages for select to authenticated
  using (
    exists (
      select 1 from public.shipments s
      where s.id = shipment_id and s.request_id is not null and public.owns_request(s.request_id)
    )
  );
