import { notFound } from "next/navigation";

/**
 * كل مسار تحت /admin بلا صفحة: 404 اللوحة (src/app/admin/not-found.tsx) لا 404 الموقع. على سطح اللوحة
 * (APP_SURFACE=admin) يعيد proxy كتابة كل مسار إلى /admin<المسار>، فصفحات العميل (/parts، /keys …) تنتهي هنا.
 *
 * وهذا ما يُبقي صفحات الموقع ثابتة: 404 الجذر (src/app/not-found.tsx) يدخل في شجرة كل صفحة، فلو قرأ السطح وقت
 * الطلب (connection) صارت كل الصفحات ديناميكية. هنا المسار ديناميكي أصلاً، فيُقرأ السطح وقت الطلب بلا ثمن.
 */
export default function AdminMissingPage(): never {
  notFound();
}
