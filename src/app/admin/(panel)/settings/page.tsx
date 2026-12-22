import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { CenterForm, HoursForm, SeasonsForm } from "@/components/admin/settings/CenterGroups";
import { AgentForm, AlertsForm, BookingForm, DeliveryForm, PricingForm, ReturnsForm, VatForm, WeightForm } from "@/components/admin/settings/OperationGroups";
import { ReadOnlyLinks } from "@/components/admin/settings/ReadOnlyLinks";
import { SettingsTabs, settingsTabOf } from "@/components/admin/settings/SettingsTabs";
import { loadSettingsData } from "@/lib/db/admin/settings";

const SECTION = sectionByKey("settings");

export const metadata: Metadata = { title: SECTION.label };

/**
 * الإعدادات (برومت v3.0 §5.11، للقائد وحده بتطبيق التحقق): كل مفتاح بقيمته الأولى من جدول settings،
 * مجمّعة في تبويبات. كل مجموعة تُحفظ وحدها بتأكيد يقول وش يتغير، وتُسجَّل باسم القائد، ويتحدث الموقع بلا نشر.
 */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { db } = await requireSection("settings");
  const tab = settingsTabOf((await searchParams).tab);
  const data = await loadSettingsData(db);
  return (
    <>
      <PageHeader title={SECTION.label} description="أي تغيير هنا يسري على الموقع واللوحة معاً، ويُسجَّل باسمك بقيمته قبل وبعد." />
      <SettingsTabs current={tab} />
      <div className="adm-set-stack">
        {tab === "center" ? (
          <>
            <CenterForm data={data} />
            <HoursForm data={data} />
            <SeasonsForm data={data} />
          </>
        ) : null}
        {tab === "booking" ? (
          <>
            <BookingForm data={data} />
            <PricingForm data={data} />
          </>
        ) : null}
        {tab === "delivery" ? (
          <>
            <DeliveryForm data={data} />
            <WeightForm data={data} />
            <ReturnsForm data={data} />
            <AgentForm data={data} />
            <ReadOnlyLinks data={data} />
          </>
        ) : null}
        {tab === "tax" ? <VatForm data={data} /> : null}
        {tab === "alerts" ? <AlertsForm data={data} /> : null}
      </div>
    </>
  );
}
