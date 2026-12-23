import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShipmentDetailView } from "@/components/admin/shipping/ShipmentDetailView";
import { loadShipmentDetail } from "@/lib/db/admin/shipping";
import { requireStaff } from "@/lib/db/session";
import { mediaUrl } from "@/lib/media/store";

export const metadata: Metadata = { title: "الشحنة" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** صفحة الشحنة (/admin/shipping/<id>): الحالة والكراتين وأحداثها ووصولها ومطالبة الناقل */
export default async function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { db, staff } = await requireStaff();
  if (!staff.permissions.includes("ship") && !staff.permissions.includes("approve")) notFound();
  const detail = await loadShipmentDetail(db, id);
  if (!detail) notFound();
  const ids = detail.packages.flatMap((p) => [p.photo_part_media_id, p.photo_inside_media_id, p.photo_closed_media_id]);
  const urls = await Promise.all(ids.map(async (mid) => [mid, await mediaUrl(db, mid).catch(() => null)] as const));
  const photoUrls = Object.fromEntries(urls.filter((e): e is readonly [string, string] => !!e[1]));
  return <ShipmentDetailView detail={detail} photoUrls={photoUrls} isLeader={staff.role === "leader"} canShip={staff.permissions.includes("ship")} />;
}
