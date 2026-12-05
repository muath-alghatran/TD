import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { getBookingRules, listGrades, listMessageTemplates, listTasfiyaOffers } from "@/lib/data";

/** لوحة التحكم التجريبية: الطلبات والاعتماد ورسالة واتساب والدفع والمراحل، والأسعار للمدير */
export default async function AdminPage() {
  const [offers, grades, templates, rules] = await Promise.all([
    listTasfiyaOffers(),
    listGrades(),
    listMessageTemplates(),
    getBookingRules(),
  ]);
  return <AdminDashboard offers={offers} grades={grades} templates={templates} rules={rules} />;
}
