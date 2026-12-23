import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffAuthFrame } from "@/components/auth/staff/StaffAuthFrame";
import { StaffMfaForm } from "@/components/auth/staff/StaffMfaForm";
import { StaffSignOut } from "@/components/auth/staff/StaffSignOut";
import { staffAuthBackend } from "@/lib/db/auth/backend";
import { STAFF_LOGIN_PATH, STAFF_PASSWORD_PATH } from "@/lib/db/auth/constants";
import { mfaMode } from "@/lib/db/auth/staff-flow";
import { getSession } from "@/lib/db/session";
import { safeAdminNext } from "@/lib/validation/auth";

export const metadata: Metadata = {
  title: "تطبيق التحقق",
  description: "تطبيق التحقق لحساب الموظف.",
  robots: { index: false, follow: false, nocache: true },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * تطبيق التحقق (TOTP) إلزامي للقائد ولمن فرضه القائد عليه: التسجيل أول مرة (رمز QR)، ثم الكود مع كل
 * دخول، والجلسة بعده aal2. من لا يحتاجه أو أكمله يرجع لخطوته التالية.
 */
export default async function StaffMfaPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeAdminNext(typeof params.next === "string" ? params.next : undefined);
  const session = await getSession();
  if (session.kind !== "staff") redirect(`${STAFF_LOGIN_PATH}?next=${encodeURIComponent(next)}`);
  if (session.staff.gate !== "mfa") {
    redirect(session.staff.gate === "password" ? `${STAFF_PASSWORD_PATH}?next=${encodeURIComponent(next)}` : next);
  }
  const state = await mfaMode(await staffAuthBackend(), session.actor);
  return (
    <StaffAuthFrame foot={<StaffSignOut />}>
      <StaffMfaForm mode={state.mode} next={next} />
    </StaffAuthFrame>
  );
}
