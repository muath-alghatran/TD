import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomerBlock } from "@/components/admin/customers/CustomerBlock";
import { CustomerNotes } from "@/components/admin/customers/CustomerNotes";
import { Chip } from "@/components/admin/kit/Chip";
import { DetailLayout, DetailSection, Facts } from "@/components/admin/kit/DetailLayout";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { formatDay, formatDayTime } from "@/components/admin/kit/time";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { KIND_LABELS, STAGE_TONES } from "@/lib/admin/orders/labels";
import { SITE_URL } from "@/lib/data/documents";
import { loadCustomerFile } from "@/lib/db/admin/customers";
import { can } from "@/lib/db/session";
import { PAYMENT_STATUS_LABELS, STAFF_STAGE_LABELS } from "@/lib/domain/transitions";
import { formatSar } from "@/lib/money";
import { customerIdSchema } from "@/lib/validation/admin/customers";

export const metadata: Metadata = { title: "ملف العميل" };

function rating(value: number | null): string {
  return value == null ? "—" : `${value}/5`;
}

/** ملف العميل (برومت v3.0 §5.7): سياراته وعناوينه وطلباته وفواتيره ووثائقه وتقييماته وملاحظاته، وحظر بسبب بصلاحية */
export default async function CustomerFilePage({ params }: { params: Promise<{ id: string }> }) {
  const { session, db } = await requireSection("customers");
  const id = customerIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const file = await loadCustomerFile(db, id.data);
  if (!file) notFound();
  const { customer } = file;
  const name = customer.name?.trim() || "عميل بلا اسم";

  return (
    <DetailLayout
      title={name}
      kind="عميل"
      back={{ href: adminHref("/customers"), label: "العملاء" }}
      status={customer.blocked ? <Chip tone="dashed" icon="alertTriangle">محظور</Chip> : <Chip tone="neutral">عادي</Chip>}
      actionsLabel="حظر العميل"
      actions={
        <CustomerBlock
          customerId={customer.id}
          customerName={name}
          blocked={customer.blocked}
          blockedReason={customer.blocked_reason}
          allowed={can(session, "approve")}
        />
      }
      actionsNote={customer.blocked ? "العميل محظور من إرسال طلبات جديدة" : "الحظر يوقف طلباته الجديدة فقط"}
    >
      <DetailSection title="بيانات العميل">
        <Facts
          items={[
            { label: "الجوال", value: <bdi className="t-data" dir="ltr">{customer.phone}</bdi> },
            { label: "سجّل في", value: formatDay(customer.created_at) },
            { label: "رسائل الطلب على واتساب", value: customer.order_messages_consent_at ? `موافق منذ ${formatDay(customer.order_messages_consent_at)}` : "لم يوافق" },
            { label: "الرسائل التسويقية", value: customer.marketing_consent ? "موافق" : "لا" },
            ...(customer.blocked ? [{ label: "سبب الحظر", value: customer.blocked_reason ?? "—" }] : []),
          ]}
        />
        {file.phone_full ? null : <p className="adm-ppl-sub">الجوال مخفي جزئياً. رؤيته كاملة بصلاحية «رؤية الجوال كاملاً» من القائد.</p>}
      </DetailSection>

      <DetailSection title={`الطلبات (${file.requests.length})`}>
        {file.requests.length === 0 ? (
          <EmptyState icon="clipboardList" title="ما أرسل طلباً بعد" heading={3} compact>
            أول طلب يرسله يظهر هنا.
          </EmptyState>
        ) : (
          <ul className="adm-ppl-list" aria-label="طلبات العميل">
            {file.requests.map((r) => (
              <li key={r.id} className="adm-ppl-row">
                <Link href={adminHref(`/orders/${r.code}`)} className="adm-ppl-link">
                  <b className="t-data" dir="ltr">{r.code}</b>
                  <span>
                    {KIND_LABELS[r.kind]} · {r.service_label}
                  </span>
                </Link>
                <span className="adm-ppl-meta">
                  <Chip tone={STAGE_TONES[r.stage]}>{STAFF_STAGE_LABELS[r.stage]}</Chip>
                  {r.payment_status !== "unpaid" ? <Chip tone="outline">{PAYMENT_STATUS_LABELS[r.payment_status]}</Chip> : null}
                  {r.total != null ? <span className="t-data">{formatSar(r.total)} ر.س</span> : null}
                  <time dateTime={r.created_at}>{formatDay(r.created_at)}</time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection title={`سياراته (${file.vehicles.length})`}>
        {file.vehicles.length === 0 ? (
          <p className="adm-ppl-empty">ما أضاف سيارة بعد. تظهر هنا السيارات اللي يحفظها في «كراجي».</p>
        ) : (
          <ul className="adm-ppl-list" aria-label="سيارات العميل">
            {file.vehicles.map((v) => (
              <li key={v.id} className="adm-ppl-row">
                <span>
                  <b>{v.nickname?.trim() || v.label}</b>
                  {v.nickname ? <span className="adm-ppl-sub"> {v.label}</span> : null}
                </span>
                <span className="adm-ppl-meta">
                  {v.year ? <span className="t-data">{v.year}</span> : null}
                  {v.vin ? <bdi className="t-data" dir="ltr">{v.vin}</bdi> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection title={`عناوينه (${file.addresses.length})`}>
        {file.addresses.length === 0 ? (
          <p className="adm-ppl-empty">ما حفظ عنواناً بعد. العنوان يُحفظ مع أول طلب توصيل.</p>
        ) : (
          <ul className="adm-ppl-list" aria-label="عناوين العميل">
            {file.addresses.map((a) => (
              <li key={a.id} className="adm-ppl-row">
                <span>
                  <b>{a.recipient_name}</b>
                  <span className="adm-ppl-sub"> · {[a.city_name ?? a.city_id, a.district, a.street].filter(Boolean).join("، ")}</span>
                </span>
                <span className="adm-ppl-meta">
                  <bdi className="t-data" dir="ltr">{a.recipient_phone}</bdi>
                  {a.short_address ? <bdi className="t-data" dir="ltr">{a.short_address}</bdi> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection title={`فواتيره (${file.invoices.length})`}>
        {file.invoices.length === 0 ? (
          <p className="adm-ppl-empty">ما صدرت له فواتير بعد. الفاتورة تصدر عند التسليم.</p>
        ) : (
          <ul className="adm-ppl-list" aria-label="فواتير العميل">
            {file.invoices.map((i) => (
              <li key={i.id} className="adm-ppl-row">
                <Link href={adminHref(`/invoices/${i.id}`)} className="adm-ppl-link">
                  <b className="t-data" dir="ltr">{i.number}</b>
                  <span>
                    {i.kind === "credit_note" ? "إشعار دائن" : i.type === "simplified_tax" ? "فاتورة ضريبية مبسطة" : "فاتورة مبيعات"} · <bdi dir="ltr">{i.request_code}</bdi>
                    {i.is_trial ? " · تجربة" : ""}
                  </span>
                </Link>
                <span className="adm-ppl-meta">
                  <span className="t-data">{formatSar(i.total)} ر.س</span>
                  <time dateTime={i.issued_at}>{formatDay(i.issued_at)}</time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection title={`وثائقه (${file.documents.length})`}>
        {file.documents.length === 0 ? (
          <p className="adm-ppl-empty">ما صدرت له وثائق صيانة بعد. الوثيقة تصدر عند التسليم.</p>
        ) : (
          <ul className="adm-ppl-list" aria-label="وثائق العميل">
            {file.documents.map((d) => (
              <li key={d.id} className="adm-ppl-row">
                <a href={`${SITE_URL}/verify/${d.token}`} className="adm-ppl-link" target="_blank" rel="noopener">
                  <b className="t-data" dir="ltr">{d.number}</b>
                  <span>
                    وثيقة صيانة · <bdi dir="ltr">{d.request_code}</bdi>
                    {d.sample ? " · نموذج" : ""}
                  </span>
                </a>
                <span className="adm-ppl-meta">
                  <Chip tone={d.status === "valid" ? "neutral" : "dashed"}>{d.status === "valid" ? "سارية" : d.status === "superseded" ? "مستبدلة" : "ملغاة"}</Chip>
                  <time dateTime={d.issued_at}>{formatDay(d.issued_at)}</time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection title={`تقييماته (${file.reviews.length})`}>
        {file.reviews.length === 0 ? (
          <p className="adm-ppl-empty">ما قيّم طلباً بعد. التقييم يوصله برابط بعد التسليم.</p>
        ) : (
          <ul className="adm-ppl-list" aria-label="تقييمات العميل">
            {file.reviews.map((r) => (
              <li key={r.id} className="adm-ppl-row">
                <span>
                  <b className="t-data" dir="ltr">{r.request_code}</b>
                  <span className="adm-ppl-sub">
                    {" "}
                    · القطعة {rating(r.part_rating)} · التغليف {rating(r.packing_rating)} · التوصيل {rating(r.delivery_rating)}
                    {r.matched === false ? " · ما طابقت سيارته" : ""}
                  </span>
                  {r.comment ? <p className="adm-ppl-note-body">{r.comment}</p> : null}
                </span>
                <span className="adm-ppl-meta">
                  <Chip tone={r.status === "published" ? "neutral" : "dashed"}>{r.status === "published" ? "منشور" : r.status === "hidden" ? "مخفي" : "بانتظار"}</Chip>
                  {r.used_at ? <time dateTime={r.used_at}>{formatDayTime(r.used_at)}</time> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>

      <DetailSection title="ملاحظات داخلية">
        <CustomerNotes customerId={customer.id} initial={file.notes.map((n) => ({ id: n.id, body: n.body, author_name: n.author_name, created_at: n.created_at }))} />
      </DetailSection>
    </DetailLayout>
  );
}
