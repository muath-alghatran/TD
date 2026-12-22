import Link from "next/link";
import { useId, type ReactNode } from "react";
import { AdminIcon } from "./AdminIcon";

/**
 * صفحة التفاصيل (برومت v3.0 §5.1 و§5.3): رأس بالرمز والنوع والحالة والوقت الباقي، ثم أقسام بطاقات،
 * والسجل الزمني بجانبها من 1180 (وتحتها قبل ذلك)، وشريط إجراءات ثابت أسفل الشاشة. يعمل في الخادم،
 * والأزرار التفاعلية داخل actions مكونات عميل (ConfirmDialog لكل إجراء مالي أو نهائي).
 *
 *   <DetailLayout title="TD-00042" kind="طلب قطع"
 *     back={{ href: adminHref("/orders"), label: "الطلبات" }}
 *     status={<Chip tone="live">بانتظار الاعتماد</Chip>}
 *     countdown={<CountdownBadge due={clock.due} />}
 *     timeline={<Timeline events={events} />}
 *     actions={<ApproveButton … />} actionsNote="المبلغ محسوب من البنود والرسوم">
 *     <DetailSection title="العميل"><Facts items={[{ label: "الجوال", value: maskPhone(phone) }]} /></DetailSection>
 *   </DetailLayout>
 */
export function DetailLayout({
  title,
  kind,
  status,
  countdown,
  meta,
  back,
  timeline,
  actions,
  actionsNote,
  actionsLabel = "إجراءات",
  children,
}: {
  /** h1 الصفحة: رمز الطلب أو اسم العميل */
  title: ReactNode;
  kind?: ReactNode;
  status?: ReactNode;
  countdown?: ReactNode;
  meta?: ReactNode;
  back?: { href: string; label: string };
  timeline?: ReactNode;
  actions?: ReactNode;
  actionsNote?: ReactNode;
  actionsLabel?: string;
  children: ReactNode;
}) {
  const timelineId = useId();
  return (
    <div className="adm-detail">
      <header className="adm-detail-hd">
        {back ? (
          <Link href={back.href} className="adm-back">
            <AdminIcon name="chevronRight" size={18} strokeWidth={2} />
            {back.label}
          </Link>
        ) : null}
        <div className="adm-detail-title-row">
          <h1 className="adm-detail-title">{title}</h1>
          {kind ? <span className="adm-detail-kind">{kind}</span> : null}
        </div>
        {status || countdown ? (
          <div className="adm-detail-status">
            {status}
            {countdown}
          </div>
        ) : null}
        {meta ? <div className="adm-detail-meta">{meta}</div> : null}
      </header>

      <div className={`adm-detail-grid${timeline ? " has-aside" : ""}`}>
        <div className="adm-detail-main">{children}</div>
        {timeline ? (
          <aside className="adm-detail-aside" aria-labelledby={timelineId}>
            <section className="card adm-sec">
              <h2 id={timelineId} className="adm-sec-title adm-sec-title-solo">
                السجل
              </h2>
              {timeline}
            </section>
          </aside>
        ) : null}
      </div>

      {actions ? (
        <ActionBar note={actionsNote} label={actionsLabel}>
          {actions}
        </ActionBar>
      ) : null}
    </div>
  );
}

/** قسم بطاقة بعنوان h2 وأزرار اختيارية في طرفه */
export function DetailSection({ title, id, actions, children }: { title: ReactNode; id?: string; actions?: ReactNode; children: ReactNode }) {
  const auto = useId();
  const headingId = `${id ?? auto}-h`;
  return (
    <section className="card adm-sec" id={id} aria-labelledby={headingId}>
      <div className="adm-sec-hd">
        <h2 id={headingId} className="adm-sec-title">
          {title}
        </h2>
        {actions ? <div className="adm-sec-actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** حقائق اسم وقيمة (dl): عمودان من الآيباد. القيمة الناقصة «—» */
export function Facts({ items }: { items: readonly { label: ReactNode; value: ReactNode | null | undefined }[] }) {
  return (
    <dl className="adm-dl">
      {items.map((item, i) => (
        <div key={i} className="adm-dl-row">
          <dt>{item.label}</dt>
          <dd>
            {item.value ?? (
              <>
                <span aria-hidden="true" className="muted">
                  —
                </span>
                <span className="visually-hidden">غير محدد</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * شريط الإجراءات الثابت أسفل الشاشة (فوق الشريط السفلي على الجوال): سطر يشرح، والأزرار. الإجراء
 * الأساسي واحد (.btn-primary) والباقي ثانوي.
 */
export function ActionBar({ note, label = "إجراءات", children }: { note?: ReactNode; label?: string; children: ReactNode }) {
  return (
    <div className="adm-actionbar" role="region" aria-label={label}>
      <div className="adm-actionbar-in">
        {note ? <p className="adm-actionbar-note">{note}</p> : null}
        <div className="adm-actionbar-btns">{children}</div>
      </div>
    </div>
  );
}
