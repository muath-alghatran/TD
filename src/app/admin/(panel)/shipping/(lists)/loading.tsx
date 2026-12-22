import { LoadingState, Skeleton, SkeletonRows, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل التحميل بين تبويبات الشحن: شريط التبويبات يبقى ومكان الصفحة محجوز */
export default function ShippingLoading() {
  return (
    <LoadingState label="جارٍ فتح الشحن…">
      <div className="adm-loading-page">
        <Skeleton width="min(220px, 60%)" height={30} />
        <SkeletonText lines={1} />
        <SkeletonRows rows={6} cols={5} />
      </div>
    </LoadingState>
  );
}
