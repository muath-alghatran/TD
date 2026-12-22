import { LoadingState, Skeleton, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل تحميل صفحة الشحنة */
export default function ShipmentLoading() {
  return (
    <LoadingState label="جارٍ فتح الشحنة…">
      <div className="adm-loading-page">
        <Skeleton width="min(260px, 70%)" height={32} />
        <SkeletonText lines={4} />
        <Skeleton width="100%" height={180} />
      </div>
    </LoadingState>
  );
}
