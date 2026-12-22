import {
  LoadingState,
  Skeleton,
  SkeletonRows,
  SkeletonText,
} from "@/components/admin/kit/Skeleton";

/** هيكل صفحة الطلب: الرأس والبطاقات تحجز مكانها */
export default function OrderLoading() {
  return (
    <LoadingState label="جارٍ فتح الطلب…">
      <div className="adm-loading-page">
        <Skeleton width="min(220px, 50%)" height={34} />
        <SkeletonText lines={2} />
        <SkeletonRows rows={4} cols={3} />
        <SkeletonText lines={3} />
      </div>
    </LoadingState>
  );
}
