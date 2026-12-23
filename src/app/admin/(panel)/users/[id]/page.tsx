import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Chip } from "@/components/admin/kit/Chip";
import { DetailLayout, DetailSection, Facts } from "@/components/admin/kit/DetailLayout";
import { formatDayTime } from "@/components/admin/kit/time";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { PermissionMatrix } from "@/components/admin/users/PermissionMatrix";
import { StaffActions } from "@/components/admin/users/StaffActions";
import { deviceLabel } from "@/components/admin/users/activity-format";
import { loadStaffMember, loadStaffSessions } from "@/lib/db/admin/users";
import { STAFF_ROLE_LABELS } from "@/lib/domain/permissions";
import { staffIdSchema } from "@/lib/validation/admin/users";

export const metadata: Metadata = { title: "حساب موظف" };

/** حساب موظف (برومت v3.0 §5.9): بياناته، ومصفوفة صلاحياته، وجلساته ومرات دخوله، وإجراءاته بتأكيد */
export default async function StaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { db, staff: me } = await requireSection("users");
  const id = staffIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const member = await loadStaffMember(db, id.data);
  if (!member) notFound();
  const sessions = await loadStaffSessions(db, member.id);

  return (
    <DetailLayout
      title={member.display_name}
      kind={STAFF_ROLE_LABELS[member.role]}
      back={{ href: adminHref("/users"), label: "المستخدمون" }}
      status={
        <>
          {member.active ? <Chip tone="neutral">نشط</Chip> : <Chip tone="dashed">معطّل</Chip>}
          {member.must_change_password ? <Chip tone="outline">ينتظر تغيير كلمة المرور</Chip> : null}
          {member.mfa_required ? <Chip tone="outline" icon="shield">تطبيق التحقق مفروض</Chip> : null}
        </>
      }
      actionsLabel="إجراءات الحساب"
      actions={
        <StaffActions
          staffId={member.id}
          username={member.username}
          displayName={member.display_name}
          role={member.role}
          active={member.active}
          mfaRequired={member.mfa_required}
          isSelf={member.id === me.id}
        />
      }
      actionsNote="كل إجراء يطلب تأكيداً ويُسجَّل باسمك في سجل النشاط"
    >
      <DetailSection title="الحساب">
        <Facts
          items={[
            { label: "اسم المستخدم", value: <bdi className="t-data" dir="ltr">{member.username}</bdi> },
            { label: "الدور", value: STAFF_ROLE_LABELS[member.role] },
            { label: "آخر دخول", value: member.last_login_at ? formatDayTime(member.last_login_at) : "ما دخل بعد" },
            { label: "أُنشئ في", value: formatDayTime(member.created_at) },
            { label: "إخراجه من الأجهزة", value: member.sessions_revoked_at ? formatDayTime(member.sessions_revoked_at) : "ما صار" },
            ...(member.locked_now && member.locked_until ? [{ label: "مقفل مؤقتاً حتى", value: formatDayTime(member.locked_until) }] : []),
          ]}
        />
      </DetailSection>

      <DetailSection title="الصلاحيات">
        <PermissionMatrix staffId={member.id} role={member.role} initial={member.permissions} />
      </DetailSection>

      <DetailSection title="مرات الدخول والجلسات" id="sessions">
        {sessions.sessions === null ? (
          <p className="adm-ppl-sub">قائمة الجلسات المفتوحة غير متاحة في هذا الوضع، ومرات الدخول أدناه كافية.</p>
        ) : sessions.sessions.length === 0 ? (
          <p className="adm-ppl-empty">ما فيه جلسات مفتوحة الآن.</p>
        ) : (
          <>
            <h3 className="adm-ppl-h3">الجلسات المفتوحة ({sessions.sessions.length})</h3>
            <ul className="adm-ppl-list" aria-label="الجلسات المفتوحة">
              {sessions.sessions.map((s) => (
                <li key={s.id} className="adm-ppl-row">
                  <span>{deviceLabel(s.user_agent)}</span>
                  <span className="adm-ppl-meta">
                    <time dateTime={s.created_at}>بدأت {formatDayTime(s.created_at)}</time>
                    {s.ip ? <bdi className="t-data" dir="ltr">{s.ip}</bdi> : null}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <h3 className="adm-ppl-h3">آخر مرات الدخول</h3>
        {sessions.logins.length === 0 ? (
          <p className="adm-ppl-empty">ما سجّل دخولاً بعد.</p>
        ) : (
          <ul className="adm-ppl-list" aria-label="مرات الدخول">
            {sessions.logins.slice(0, 30).map((l, i) => (
              <li key={`${l.at}-${i}`} className="adm-ppl-row">
                <span>
                  {deviceLabel(l.user_agent)} · {l.success ? "دخول ناجح" : "محاولة فاشلة"}
                </span>
                <span className="adm-ppl-meta">
                  <time dateTime={l.at}>{formatDayTime(l.at)}</time>
                  {l.ip ? <bdi className="t-data" dir="ltr">{l.ip}</bdi> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>
    </DetailLayout>
  );
}
