import Link from "next/link";
import type { SettingsData } from "@/lib/db/admin/settings";
import { DetailSection, Facts } from "../kit/DetailLayout";
import { adminHref } from "../shell/surface";

/** ما يُعدَّل في شاشات أخرى: يُعرض هنا للقراءة مع رابط الشاشة التي تعدّله */
export function ReadOnlyLinks({ data }: { data: SettingsData }) {
  const bands = data.towBands.length;
  const activeCities = data.cities.filter((c) => c.active).length;
  const activeCarriers = data.carriers.filter((c) => c.active).length;
  return (
    <DetailSection title="يُعدَّل في شاشات أخرى">
      <Facts
        items={[
          {
            label: "شرائح السطحة وأسعارها",
            value: (
              <>
                {bands === 0 ? "ما عُرّفت شرائح بعد" : `${bands} شريحة`} · <Link className="adm-pr-link" href={adminHref("/prices/tow")}>افتح أسعار السطحة</Link>
              </>
            ),
          },
          {
            label: "الناقلون وبطاقاتهم ومواعيد الاستلام",
            value: (
              <>
                {data.carriers.length === 0 ? "ما فيه ناقلين" : `${activeCarriers} مفعّل من ${data.carriers.length}`} · <Link className="adm-pr-link" href={adminHref("/shipping/cities")}>افتح المدن والناقلين</Link>
              </>
            ),
          },
          {
            label: "المدن ورسوم الشحن",
            value: (
              <>
                {activeCities} مدينة مفعّلة · <Link className="adm-pr-link" href={adminHref("/prices/fees")}>افتح رسوم الشحن</Link>
              </>
            ),
          },
          {
            label: "المخزون ومصادر الاستلام",
            value: (
              <>
                {data.origins.length} مصدر · <Link className="adm-pr-link" href={adminHref("/shipping/inventory")}>افتح المخزون</Link>
              </>
            ),
          },
        ]}
      />
    </DetailSection>
  );
}
