import { LoadingState, Skeleton, SkeletonRows, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل التحميل بين صفحات الكتالوج: التبويبات تبقى، ومكان الصفحة محجوز بشكل عنوانها وجدولها */
export default function CatalogLoading() {
  return (
    <LoadingState label="جارٍ فتح الكتالوج…">
      <div className="adm-loading-page">
        <Skeleton width="min(220px, 60%)" height={30} />
        <SkeletonText lines={1} />
        <SkeletonRows rows={8} cols={4} />
      </div>
    </LoadingState>
  );
}
