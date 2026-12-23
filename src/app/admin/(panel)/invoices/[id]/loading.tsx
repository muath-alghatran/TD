import { LoadingState, Skeleton, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل تحميل إغلاق الكاش */
export default function InvoiceLoading() {
  return (
    <LoadingState label="جارٍ فتح الفاتورة…">
      <div className="adm-loading-page">
        <Skeleton width="min(260px, 70%)" height={32} />
        <Skeleton width="100%" height={160} />
        <SkeletonText lines={3} />
      </div>
    </LoadingState>
  );
}
