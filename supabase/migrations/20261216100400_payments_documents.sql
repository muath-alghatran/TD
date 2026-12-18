-- الدفع والفواتير والوثائق والتقييم والإرجاع والرسائل (docs/brief-v3.0.md §4.5 و§5.8، والقرار 12 و14).
-- الدفع في نسخة الافتتاح يدوي: كاش أو رابط يدوي برقم مرجع فريد. الفاتورة بعدّاد بلا فجوات، والإلغاء
-- بإشعار دائن. وثيقة الصيانة للطلبات التي عُمل فيها على السيارة في المركز فقط.

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  kind text not null check (kind in ('payment', 'refund')),
  method text not null check (method in ('cash', 'manual_link', 'moyasar')),
  amount integer not null check (amount > 0),
  reference text check (reference is null or length(btrim(reference)) between 1 and 120),
  actor uuid references public.staff (id) on delete set null,
  at timestamptz not null default now(),
  note text check (note is null or length(note) <= 500)
);
create index payments_request on public.payments (request_id, at);
create index payments_actor_day on public.payments (actor, at);
-- رقم العملية فريد لكل طريقة دفع (الملحق ب 9.2)
create unique index payments_reference_unique on public.payments (kind, method, reference) where reference is not null;

-- إغلاق الكاش اليومي لكل مشرف يعتمده القائد
create table public.cash_closings (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete restrict,
  day date not null,
  counted integer not null check (counted >= 0),
  -- مجموع الكاش المسجّل باسمه في يومه (يُحسب في القاعدة)
  system integer not null default 0,
  status text not null default 'submitted' check (status in ('submitted', 'approved')),
  approved_by uuid references public.staff (id) on delete set null,
  note text,
  at timestamptz not null default now(),
  unique (staff_id, day)
);

create or replace function public.cash_closing_system() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.counted is distinct from old.counted or new.day is distinct from old.day then
    new.system := coalesce((
      select sum(case p.kind when 'payment' then p.amount else -p.amount end)
      from public.payments p
      where p.actor = new.staff_id and p.method = 'cash' and public.riyadh_date(p.at) = new.day
    ), 0);
  end if;
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then
    if public.is_end_user() and not public.is_leader() then
      raise exception 'leader_only' using errcode = 'insufficient_privilege';
    end if;
    new.approved_by := coalesce(new.approved_by, auth.uid());
  end if;
  return new;
end
$$;
create trigger cash_closing_system before insert or update on public.cash_closings
  for each row execute function public.cash_closing_system();

-- الفواتير: الرقم من next_counter داخل معاملة الإصدار، والنوع يُثبت عند الإصدار (القرار 14)
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint not null,
  kind text not null default 'invoice' check (kind in ('invoice', 'credit_note')),
  original_invoice_id uuid references public.invoices (id) on delete restrict,
  -- simplified_tax: فاتورة ضريبية مبسطة برمز QR · sales: فاتورة مبيعات
  type text not null check (type in ('simplified_tax', 'sales')),
  is_trial boolean not null default false,
  request_id uuid not null references public.requests (id) on delete restrict,
  token text not null unique,
  token_revoked_at timestamptz,
  issued_at timestamptz not null default now(),
  -- من بنود الطلب لا من جدول الأسعار: الاسم والجودة والكمية والسعر والضمان
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  subtotal integer not null,
  vat_amount integer not null default 0,
  total integer not null,
  seller jsonb not null,
  buyer jsonb not null,
  qr_payload text,
  issued_by uuid references public.staff (id) on delete set null,
  unique (kind, number),
  check ((kind = 'credit_note') = (original_invoice_id is not null))
);
create index invoices_request on public.invoices (request_id);

alter table public.requests
  add constraint requests_invoice_fk foreign key (invoice_id) references public.invoices (id) on delete set null;

-- وثيقة الصيانة (شكل MaintenanceDocumentRow في src/data/maintenance-documents.ts) — رقمها TD-K- ثم رقم الطلب
create table public.maintenance_documents (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  number text not null,
  request_id uuid references public.requests (id) on delete restrict,
  issued_at timestamptz not null default now(),
  sample boolean not null default false,
  status text not null default 'valid' check (status in ('valid', 'superseded', 'revoked')),
  -- كاملاً في الجدول، ولا يخرج للعامة إلا مموّهاً (token_document)
  customer_phone text not null default '',
  vehicle jsonb not null default '{}',
  services text[] not null default '{}',
  parts jsonb not null default '[]',
  electrical_readings jsonb not null default '[]',
  alignment_readings jsonb not null default '[]',
  photos jsonb not null default '[]',
  warranty_items jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create unique index maintenance_documents_one_valid on public.maintenance_documents (request_id)
  where status = 'valid' and request_id is not null;

-- التقييم لمرة واحدة (البند 5.6 والسؤال الرابع في الملحق أ)
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.requests (id) on delete cascade,
  token text not null unique,
  used_at timestamptz,
  part_rating smallint check (part_rating between 1 and 5),
  packing_rating smallint check (packing_rating between 1 and 5),
  delivery_rating smallint check (delivery_rating between 1 and 5),
  -- «القطعة طابقت سيارتك؟»
  matched boolean,
  comment text check (comment is null or length(comment) <= 1000),
  photo_media_id uuid references public.media (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  show_name boolean not null default false,
  created_at timestamptz not null default now()
);

-- الإرجاع والتلف (البند 5.7 مع الملحقين)
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  type text not null check (type in ('withdrawal', 'our_error', 'transit_damage', 'warranty')),
  -- اختياري في العدول
  reason text check (reason is null or length(reason) <= 500),
  -- [{request_item_id, quantity}]
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  photos uuid[] not null default '{}',
  status text not null default 'submitted' check (status in (
    'submitted', 'approved', 'rejected', 'received', 'inspected', 'refunded', 'closed'
  )),
  shipping_borne_by text check (shipping_borne_by in ('customer', 'centre')),
  inspection_result text check (inspection_result in ('restock', 'supplier_claim', 'installed_reject', 'transit_damaged')),
  part_fate text,
  -- إيصال فوري برقمه ووقته في «طلباتي»
  receipt_number text not null unique,
  return_shipment_id uuid,
  refund_amount integer check (refund_amount >= 0),
  decided_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index returns_request on public.returns (request_id);
create trigger returns_updated_at before update on public.returns
  for each row execute function public.set_updated_at();
create trigger returns_audit after update or delete on public.returns
  for each row execute function public.audit_row();

-- رسائل واتساب في نسخة الافتتاح روابط wa.me: الضغطة «فُتحت» بمن ضغطها، و«أرسلتها» بمن أرسلها
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  template_key text not null,
  channel text not null default 'wa_link' check (channel in ('wa_link')),
  body text not null,
  opened_by uuid references public.staff (id) on delete set null,
  opened_at timestamptz,
  sent_by uuid references public.staff (id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_request on public.notifications (request_id, created_at);
