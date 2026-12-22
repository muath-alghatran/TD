import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { PartLocation } from "@/components/diagram/PartLocation";
import { PartOrder, type GradeOption } from "@/components/parts/PartOrder";
import { PartPlace } from "@/components/parts/PartPlace";
import { PartShape } from "@/components/parts/PartShape";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { Icon } from "@/components/ui/Icon";
import { vatNote } from "@/components/requests/price-text";
import { CENTER } from "@/lib/center-info";
import { getPartType, getPartsCatalog, getPublicSettings, getVehicleCatalog, listDiagramZones, listGrades, listPrices, listWarrantyRules } from "@/lib/data";
import { partPromiseLine } from "@/lib/db/orders/preview";
import { DEFAULT_PROMISE_SETTINGS } from "@/lib/default-promise-settings";
import { pageMetadata } from "@/lib/seo";
import { DEFAULT_BODY } from "@/lib/vehicle-choice";

export async function generateStaticParams() {
  const { types } = await getPartsCatalog();
  return types.map((t) => ({ part: t.key }));
}

export async function generateMetadata({ params }: PageProps<"/parts/[part]">): Promise<Metadata> {
  const { part } = await params;
  const type = await getPartType(part);
  if (!type) return { title: "قطع الغيار" };
  return pageMetadata({
    title: `${type.name} في ${CENTER.city}`,
    description: `اطلب ${type.name} لسيارتك من ${CENTER.legalName}: وكالة أو درجة أولى، والسعر حسب سيارتك، والضمان مكتوب يشمل التركيب عندنا.`,
    path: `/parts/${type.key}`,
  });
}

/**
 * صفحة القطعة — الخطوة الثالثة في متجر القطع (برومت v2.0، القسم 5): عنوانها اسم القطعة ومعه
 * شكلها ومكانها في السيارة (رسم صغير بهيكل سيارة العميل: القطعة المرسومة في المخطط مضاءة فيه
 * بدبوسها، وما له «أقرب نقطة» فقط تضاء منطقته، وما لا منطقة له بلا بطاقة مكان)، ثم «وكالة» و«درجة
 * أولى» جنب بعض وفي كل واحدة السعر والضمان والتوفر، ثم الكمية و«أضف للسلة» (برومت v3.0 §4.2 و§4.3).
 *
 * الصفحة ثابتة: صفوف أسعار القطعة كلها (العام وتخصيصات الأجيال) تأتي معها من جدول القائد، والمتصفح
 * يختار سعر سيارة العميل؛ وتعديل السعر في اللوحة يحدّثها بـ revalidateTag (وسم prices). وسطر الوعد
 * يعرض المصدر المرجّح ومدى أيام يغطي المصدرين (الملحق ب 5.1)، وساعة القطع في رسالة الاعتماد لا هنا.
 *
 * الروابط الأقدم بأرقام القطع (/parts/<رقم>) ليست قطعة منشورة، فتتحول إلى صفحة القطع.
 */
export default async function PartPage({ params }: PageProps<"/parts/[part]">) {
  const { part } = await params;
  const type = await getPartType(part);
  if (!type) permanentRedirect("/parts");

  const [catalog, grades, rules, prices, zones, vehicleCatalog, settings] = await Promise.all([
    getPartsCatalog(),
    listGrades(),
    listWarrantyRules(),
    listPrices({ item_type: "part", item_refs: [type.key] }),
    listDiagramZones(),
    getVehicleCatalog(),
    getPublicSettings(),
  ]);
  const category = catalog.categories.find((c) => c.key === type.category_key);
  const system = catalog.systems.find((s) => s.key === type.system);
  // موضعها المرسوم في المخطط، أو منطقة أقرب نقطة لما ليس له موضع مرسوم. وما لا منطقة له بلا بطاقة مكان
  const zone = zones.find((z) => z.id === type.zone_id);
  const place = zone ?? zones.find((z) => z.id === type.near_zone_id);
  const placeKey = zone ? type.key : null;

  const options: GradeOption[] = grades.map((g) => ({ key: g.key, name: g.name }));
  const warrantyRules = rules.filter((r) => r.category_key === type.category_key).map((r) => ({ category_key: r.category_key, grade_key: r.grade_key, months: r.months }));
  // مخزون حائل يقرؤه الموظفون فقط، فالمصدر المرجّح «غير معروف» حتى تُضاف له قراءة عامة
  const promise = partPromiseLine({ min: DEFAULT_PROMISE_SETTINGS.supplyMinDays, max: DEFAULT_PROMISE_SETTINGS.supplyMaxDays }, null);

  return (
    <>
      <TopBar back="/parts" />
      <PageTransition>
        <BackRow label="قطع الغيار" back="/parts" />
        <main id="main" className="screen has-actionbar">
          <div className="page narrow parts-page">
            <Link href={system ? `/parts?system=${system.key}` : "/parts"} className="retreat">
              <Icon name="chevronRight" size={16} />
              {system ? system.name : "كل القطع"}
            </Link>
            <header className="part-head">
              <span className="tile-ic part-head-shape">
                <PartShape glyph={type.glyph} system={type.system} size={68} />
              </span>
              <div className="part-head-text">
                {category && <p className="part-head-cat">{category.name}</p>}
                <h1 className="part-title">{type.name}</h1>
                {type.synonyms.length > 0 && <p className="part-head-also">يعرفها السوق أيضاً: {type.synonyms.slice(0, 3).join("، ")}</p>}
              </div>
            </header>
            {place && (
              <div className="card part-where">
                <PartPlace zoneId={place.id} partKey={placeKey} catalog={vehicleCatalog}>
                  <PartLocation body={DEFAULT_BODY} zoneId={place.id} partKey={placeKey} />
                </PartPlace>
                <dl className="part-where-text">
                  <dt>مكانها في السيارة</dt>
                  <dd>{place.name}</dd>
                </dl>
              </div>
            )}
            <PartOrder
              part={{ key: type.key, name: type.name, category_key: type.category_key }}
              grades={options}
              prices={prices}
              warrantyRules={warrantyRules}
              vatNote={prices.length > 0 ? vatNote(settings.vat, new Date()) : null}
              promise={promise}
              catalog={vehicleCatalog}
            />
          </div>
        </main>
      </PageTransition>
    </>
  );
}
