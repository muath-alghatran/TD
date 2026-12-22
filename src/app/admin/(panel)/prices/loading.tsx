import { LoadingState, Skeleton, SkeletonRows, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل التحميل بين تبويبات الأسعار: شريط التبويبات يبقى، ومكان الصفحة محجوز بشكل عنوانها وجدولها */
export default function PricesLoading() {
  return (
    <LoadingState label="جارٍ فتح الأسعار…">
      <div className="adm-loading-page">
        <Skeleton width="min(220px, 60%)" height={30} />
        <SkeletonText lines={1} />
        <SkeletonRows rows={7} cols={4} />
      </div>
    </LoadingState>
  );
}
