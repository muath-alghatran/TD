import type { Metadata } from "next";
import Link from "next/link";
import { FeeCalculator } from "@/components/admin/fees/FeeCalculator";
import { FeeSettingsPanel } from "@/components/admin/fees/FeeSettingsPanel";
import { PartShippingTable } from "@/components/admin/fees/PartShippingTable";
import { ZoneCards } from "@/components/admin/fees/ZoneCards";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { requireSection } from "@/components/admin/shell/guard";
import { adminHref } from "@/components/admin/shell/surface";
import { loadFeesPage } from "@/lib/db/admin/fees";

export const metadata: Metadata = { title: "رسوم الشحن" };

/**
 * رسوم الشحن (برومت v3.0 §5.4 «الشحن»، الملحق أ 4 و16): مناطق الرسوم وشرائح الوزن لكل مسار، والكرتون
 * الافتراضي وأعلام الشحن لكل نوع قطعة، وحاسبة تحقق. للقائد وحده (requireSection + الـlayout + القاعدة).
 * الإعدادات ومنطقة كل مدينة للقراءة هنا مع رابط تعديلها.
 */
export default async function PricesFeesPage() {
  const { db } = await requireSection("prices");
  const data = await loadFeesPage(db);
  const citiesHref = adminHref("/shipping/cities");
  return (
    <>
      <PageHeader title="رسوم الشحن" description="شرائح الوزن لكل منطقة، والكرتون الافتراضي لكل نوع قطعة، وحاسبة تتأكد فيها من الرقم قبل ما يشوفه العميل." />
      <div className="adm-fe">
        <section aria-labelledby="fe-settings">
          <h2 id="fe-settings" className="adm-sec-title">
            الإعدادات المعتمدة (للقراءة)
          </h2>
          <FeeSettingsPanel settings={data.settings} />
        </section>

        <section aria-labelledby="fe-zones">
          <h2 id="fe-zones" className="adm-sec-title">
            مناطق الرسوم وشرائح الوزن
          </h2>
          <p className="adm-xl-note">
            الرسم = منطقة المدينة × شريحة الوزن المحتسب. الشريحة هي أصغر حد يغطي الوزن. منطقة كل مدينة تتغير من{" "}
            <Link href={citiesHref} className="adm-fe-link">
              صفحة المدن والناقلين
            </Link>
            .
          </p>
          <ZoneCards zones={data.zones} />
          {data.unzoned.length > 0 ? (
            <p className="adm-xl-note">
              مدن بلا منطقة رسوم (رسمها «بعد التأكيد» ولا تتفعل): {data.unzoned.map((c) => c.name_ar).join("، ")}.
            </p>
          ) : null}
        </section>

        <section aria-labelledby="fe-parts">
          <h2 id="fe-parts" className="adm-sec-title">
            الكرتون وأعلام الشحن لكل نوع قطعة
          </h2>
          <PartShippingTable parts={data.parts} />
        </section>

        <section aria-labelledby="fe-calc">
          <h2 id="fe-calc" className="adm-sec-title">
            حاسبة التحقق
          </h2>
          <FeeCalculator zones={data.zones} cities={data.cities} parts={data.parts} settings={data.settings} />
        </section>
      </div>
    </>
  );
}
