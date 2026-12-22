import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { ReturnsPanel } from "@/components/admin/shipping/ReturnsPanel";
import { requireSection } from "@/components/admin/shell/guard";
import { loadReturns } from "@/lib/db/admin/shipping";
import { mediaUrl } from "@/lib/media/store";

export const metadata: Metadata = { title: "الإرجاع والتلف" };

/**
 * طلبات الإرجاع (عدول، خطأ منا، تلف نقل، ضمان): القرار، ثم الاستلام والفحص ومصير القطعة، ثم الاسترداد أو
 * الإغلاق، ومطالبة الناقل. كل زر بصلاحيته، والقاعدة ترفض من لا يملكها.
 */
export default async function ReturnsPage() {
  const { db, staff } = await requireSection("shipping");
  const rows = await loadReturns(db);
  // صور العميل للإرجاعات المفتوحة فقط: المغلقة لا تحتاج قراراً
  const openPhotos = rows.filter((r) => r.status !== "rejected" && r.status !== "refunded" && r.status !== "closed").flatMap((r) => r.photos);
  const urls = await Promise.all([...new Set(openPhotos)].map(async (id) => [id, await mediaUrl(db, id).catch(() => null)] as const));
  const photoUrls = Object.fromEntries(urls.filter((e): e is readonly [string, string] => !!e[1]));
  const leader = staff.role === "leader";
  const can = (key: "approve" | "ship" | "refund") => leader || staff.permissions.includes(key);
  return (
    <>
      <PageHeader title="الإرجاع والتلف" description="القرار، ثم الفحص عند الوصول ومن يتحمل الشحن ومصير القطعة، ثم الاسترداد أو الإغلاق، ومطالبة الناقل" />
      <ReturnsPanel rows={rows} nowIso={new Date().toISOString()} caps={{ decide: can("approve"), ship: can("ship"), refund: can("refund"), leader }} photoUrls={photoUrls} />
    </>
  );
}
