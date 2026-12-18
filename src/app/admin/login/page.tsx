import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffAuthFrame } from "@/components/auth/staff/StaffAuthFrame";
import { StaffLoginForm } from "@/components/auth/staff/StaffLoginForm";
import { STAFF_MFA_PATH, STAFF_PASSWORD_PATH } from "@/lib/db/auth/constants";
import { staffLoginReason } from "@/lib/db/auth/messages";
import { getSession } from "@/lib/db/session";
import { safeAdminNext } from "@/lib/validation/auth";

export const metadata: Metadata = {
  title: "دخول الموظفين",
  description: "دخول موظفي ترست درايف إلى لوحة التحكم.",
  robots: { index: false, follow: false, nocache: true },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * دخول الموظفين (برومت v3.0 §3 «الدخول»): اسم المستخدم وكلمة المرور، ثم تطبيق التحقق أو تغيير كلمة
 * المرور حسب الحساب. الداخل بجلسة جاهزة يرجع لمساره مباشرة. ?reason= يشرح سبب الرجوع (أُخرج أو عُطّل).
 */
export default async function StaffLoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeAdminNext(typeof params.next === "string" ? params.next : undefined);
  const session = await getSession();
  if (session.kind === "staff") {
    if (session.staff.gate === "mfa") redirect(`${STAFF_MFA_PATH}?next=${encodeURIComponent(next)}`);
    if (session.staff.gate === "password") redirect(`${STAFF_PASSWORD_PATH}?next=${encodeURIComponent(next)}`);
    redirect(next);
  }
  const notice = staffLoginReason(typeof params.reason === "string" ? params.reason : null);
  return (
    <StaffAuthFrame foot="الحساب ينشئه القائد، وهو يعيد تعيين كلمة المرور إن نسيتها.">
      <StaffLoginForm next={next} notice={notice} />
    </StaffAuthFrame>
  );
}
