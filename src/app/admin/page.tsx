import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { getBookingRules, getKeyPackage, listGrades, listMessageTemplates, listTasfiyaOffers } from "@/lib/data";

/** لوحة التحكم التجريبية: الطلبات والاعتماد ورسالة واتساب والدفع والمراحل، والأسعار للمدير */
export default async function AdminPage() {
  const [keyPackage, offers, grades, templates, rules] = await Promise.all([
    getKeyPackage(),
    listTasfiyaOffers(),
    listGrades(),
    listMessageTemplates(),
    getBookingRules(),
  ]);
  return <AdminDashboard keyPackage={keyPackage} offers={offers} grades={grades} templates={templates} rules={rules} />;
}
