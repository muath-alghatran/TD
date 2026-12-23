import type { Metadata } from "next";
import { holidayDates } from "@/components/booking/slots";
import { CheckoutScreen } from "@/components/checkout/CheckoutScreen";
import { deadlineSettingsFrom } from "@/components/requests/reply-promise";
import { PageHead } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";
import { getBookingRules, getPublicSettings } from "@/lib/data";

export const metadata: Metadata = { title: "إتمام الطلب", robots: { index: false, follow: false } };

/**
 * إتمام طلب القطع: الصفحة ثابتة (قواعد المواعيد وإعدادات المهل فقط)، والسلة والمدن والأسعار تصل بعد
 * الترطيب من الجهاز وServer Actions في مكان محجوز.
 */
export default async function CheckoutPage() {
  const [rules, settings] = await Promise.all([getBookingRules(), getPublicSettings()]);
  return (
    <>
      <TopBar back="/cart" />
      <PageTransition>
        <main id="main" className="screen has-actionbar">
          <PageHead title="إتمام الطلب" back="/cart" className="page narrow" />
          <CheckoutScreen deadlines={deadlineSettingsFrom(settings)} rules={rules} holidays={holidayDates(settings.holidays)} />
        </main>
      </PageTransition>
    </>
  );
}
