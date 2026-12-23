import { LoadingState, Skeleton, SkeletonRows, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل التحميل: التبويبات تبقى، ومكان العدادات والرسم محجوز */
export default function ReportsLoading() {
  return (
    <LoadingState label="جارٍ تجهيز التقرير…">
      <div className="adm-loading-page">
        <Skeleton width="min(220px, 60%)" height={30} />
        <SkeletonText lines={1} />
        <Skeleton width="100%" height={96} />
        <Skeleton width="100%" height={220} />
        <SkeletonRows rows={4} cols={3} />
      </div>
    </LoadingState>
  );
}
