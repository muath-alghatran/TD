import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { CitiesPanel } from "@/components/admin/shipping/CitiesPanel";
import { requireSection } from "@/components/admin/shell/guard";
import { loadCitiesPage } from "@/lib/db/admin/shipping";

export const metadata: Metadata = { title: "المدن والناقلون" };

/** المدن والناقلون والمصادر والموردون (الملحق ب 6.6): للقائد ولمن عنده صلاحية الرسوم، والبطاقات للقائد وحده */
export default async function CitiesPage() {
  const { db, staff } = await requireSection("shipping");
  const isLeader = staff.role === "leader";
  if (!isLeader && !staff.permissions.includes("fees")) notFound();
  const data = await loadCitiesPage(db);
  return (
    <>
      <PageHeader title="المدن والناقلون" description="المدن المفعّلة للتوصيل، ومنطقة الرسوم ورموز الناقلين، وبطاقة كل ناقل ومواعيد استلامه" />
      <CitiesPanel data={data} isLeader={isLeader} />
    </>
  );
}
