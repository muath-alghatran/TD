import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { getBookingRules, getDocumentContext, listGrades, listMessageTemplates, listTasfiyaOffers } from "@/lib/data";

/** لوحة التحكم التجريبية: الطلبات والاعتماد ورسالة واتساب والدفع والمراحل، والأسعار للمدير */
export default async function AdminPage() {
  const [offers, grades, templates, rules, documentContext] = await Promise.all([
    listTasfiyaOffers(),
    listGrades(),
    listMessageTemplates(),
    getBookingRules(),
    getDocumentContext(),
  ]);
  return <AdminDashboard offers={offers} grades={grades} templates={templates} rules={rules} documentContext={documentContext} />;
}
