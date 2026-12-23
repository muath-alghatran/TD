import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffAuthFrame } from "@/components/auth/staff/StaffAuthFrame";
import { StaffPasswordForm } from "@/components/auth/staff/StaffPasswordForm";
import { StaffSignOut } from "@/components/auth/staff/StaffSignOut";
import { STAFF_LOGIN_PATH, STAFF_MFA_PATH } from "@/lib/db/auth/constants";
import { getSession } from "@/lib/db/session";
import { safeAdminNext } from "@/lib/validation/auth";

export const metadata: Metadata = {
  title: "كلمة مرور جديدة",
  description: "أول دخول لحساب الموظف: كلمة مرور جديدة.",
  robots: { index: false, follow: false, nocache: true },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * أول دخول (أو بعد إعادة التعيين من القائد): كلمة المرور المؤقتة تُستبدل قبل أي شيء في اللوحة. تأتي بعد
 * تطبيق التحقق لمن فُرض عليه، فلا تُغيَّر كلمة المرور بجلسة كلمة المرور المؤقتة وحدها.
 */
export default async function StaffPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeAdminNext(typeof params.next === "string" ? params.next : undefined);
  const session = await getSession();
  if (session.kind !== "staff") redirect(`${STAFF_LOGIN_PATH}?next=${encodeURIComponent(next)}`);
  if (session.staff.gate === "mfa") redirect(`${STAFF_MFA_PATH}?next=${encodeURIComponent(next)}`);
  if (!session.staff.must_change_password) redirect(next);
  return (
    <StaffAuthFrame foot={<StaffSignOut />}>
      <StaffPasswordForm next={next} displayName={session.staff.display_name} />
    </StaffAuthFrame>
  );
}
