import { LoadingState, Skeleton, SkeletonText } from "@/components/admin/kit/Skeleton";

/** هيكل التحميل: العنوان والتبويبات وبطاقة المجموعة الأولى */
export default function SettingsLoading() {
  return (
    <LoadingState label="جارٍ فتح الإعدادات…">
      <div className="adm-loading-page">
        <Skeleton width="min(220px, 60%)" height={30} />
        <SkeletonText lines={1} />
        <Skeleton width="100%" height={44} />
        <Skeleton width="100%" height={280} />
      </div>
    </LoadingState>
  );
}
