import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CashClosePanel } from "@/components/admin/accounting/CashClosePanel";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { loadMyCashDay } from "@/lib/db/admin/accounting";
import { requireStaff } from "@/lib/db/session";
import { riyadhDate } from "@/lib/domain/working-hours";

export const metadata: Metadata = { title: "إغلاق كاش اليوم" };

/** إغلاق كاش المشرف اليومي (/admin/cash، برومت v3.0 §5.8): المعدود مقابل النظام، ثم الإرسال للقائد. المندوب لا كاش له */
export default async function CashPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { db, staff } = await requireStaff();
  if (staff.role === "agent") notFound();
  const today = riyadhDate(new Date());
  const asked = (await searchParams).day;
  const day = typeof asked === "string" && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today;
  const data = await loadMyCashDay(db, staff.id, day);
  return (
    <>
      <PageHeader title="إغلاق كاش اليوم" description="اكتب اللي عددته في الدرج، ويقارنه النظام بما سجّلته باسمك من كاش، ثم يعتمده القائد." />
      <CashClosePanel key={day} data={data} staffName={staff.display_name} />
    </>
  );
}
