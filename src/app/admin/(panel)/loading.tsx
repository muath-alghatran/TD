import { LoadingState, Skeleton, SkeletonRows, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل التحميل بين الأقسام: الهيكل والقائمة يبقيان، ومكان الصفحة محجوز بأشرطة بشكلها */
export default function PanelLoading() {
  return (
    <LoadingState label="جارٍ فتح القسم…">
      <div className="adm-loading-page">
        <Skeleton width="min(240px, 60%)" height={30} />
        <SkeletonText lines={1} />
        <SkeletonRows rows={5} cols={4} />
      </div>
    </LoadingState>
  );
}
