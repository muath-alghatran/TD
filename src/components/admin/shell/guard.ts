/**
 * حارس صفحة القسم في الخادم: كل صفحة تحت src/app/admin/(panel) تناديه أول شيء. الـlayout لا يحمي الصفحة
 * (Next يرسمهما بالتوازي)، والقسم المخفي في القائمة يُفتح برابطه مباشرة إن لم يُفحص هنا. القسم الذي
 * ليس للموظف صلاحيته ← 404 (لا يُكشف وجوده، مثل requireStaff(perm) في src/lib/db/session.ts). الكتابة
 * نفسها تتحقق مرة ثالثة في دوال القاعدة وRLS.
 *
 *   export default async function PricesPage() {
 *     const { staff, db } = await requireSection("prices");
 *     …
 *   }
 */
import { notFound } from "next/navigation";
import { requireLeader, requireStaff, type StaffContext } from "@/lib/db/session";
import { canSeeSection } from "./access";
import { sectionByKey, type AdminSectionKey } from "./sections";

export async function requireSection(key: AdminSectionKey): Promise<StaffContext> {
  const section = sectionByKey(key);
  // القائد بجلسة aal2 لأقسامه (requireLeader)، والباقي بجلسة موظف جاهزة ثم قاعدة القسم
  const context = section.access.kind === "leader" ? await requireLeader() : await requireStaff();
  if (!canSeeSection(context.staff, section)) notFound();
  return context;
}
