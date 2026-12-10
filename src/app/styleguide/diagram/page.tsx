import type { Metadata } from "next";
import Link from "next/link";
import { DiagramShell } from "@/components/diagram/DiagramShell";
import { LazyDiagram } from "@/components/diagram/LazyDiagram";
import { PartLocation } from "@/components/diagram/PartLocation";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { TopBar } from "@/components/shell/TopBar";
import { getPartsCatalog } from "@/lib/data";
import { BODY_TYPES, bodyName, type BodyType } from "@/lib/data/vehicles";
import { placedParts } from "@/lib/diagram/zone-parts";
import { zoneById } from "@/lib/diagram/zones";
import { pageMetadata } from "@/lib/seo";

/** أداة تطويرية لمراجعة مخطط السيارة واختباره — لا تُفهرس */
export const metadata: Metadata = pageMetadata({
  title: "مخطط السيارة: الدليل الحي",
  description: "مخطط السيارة التفاعلي بهياكله العشرة في موقع ترست درايف، أداة تطوير داخلية.",
  noindex: true,
});

const DEFAULT_BODY: BodyType = "sedan-mid";
/** القطعة المعروضة في نموذج «مكانها في السيارة» */
const SAMPLE = { zoneId: "z1", partKey: "alternator" } as const;

function bodyFrom(value: string | string[] | undefined): BodyType {
  const key = Array.isArray(value) ? value[0] : value;
  return BODY_TYPES.find((b) => b.key === key)?.key ?? DEFAULT_BODY;
}

export default async function DiagramStyleguidePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ body: bodyParam }, catalog] = await Promise.all([searchParams, getPartsCatalog()]);
  const body = bodyFrom(bodyParam);
  const parts = placedParts(catalog.types);
  const sampleName = parts.find((p) => p.key === SAMPLE.partKey)?.name ?? SAMPLE.partKey;
  return (
    <>
      <TopBar />
      {/* عرض المحتوى مثل صفحة النموذج المرجعي (1200 شاملة الهامش) لتصح المقارنة به عند كل عرض */}
      <main id="main" className="mx-auto w-full max-w-[1200px]" style={{ padding: "20px var(--gutter) 48px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
          <h1 style={{ fontSize: "var(--h1-size)", lineHeight: "var(--h1-lh)", fontWeight: 700 }}>مخطط السيارة: الدليل الحي</h1>
          {/* تحت 1024 زر الوضع في الشريط العلوي، فلا يتكرر هنا */}
          <span className="contents max-lg:hidden">
            <ThemeToggle />
          </span>
        </div>
        <p className="lead-note" style={{ marginBottom: 16 }}>
          مخطط صفحة القطع كما يظهر للعميل: رسم لكل نوع هيكل بمقياس واحد، خمس طبقات وعشر نقاط. الهيكل في الموقع يتحدد من سيارة
          العميل، وهنا تبدّله من الروابط. المرجع{" "}
          <span dir="ltr" translate="no">
            docs/design/v2/vehicle-diagram.html
          </span>
          . الرسم يصل من الخادم كاملاً، ومنطقه التفاعلي يُحمَّل حين يقترب المخطط من الشاشة أو يفتح الرابط نقطة أو مع أول لمسة.
          وتحت قطع النقطة المفتوحة زر ثانوي «احجز فحص لهذي المنطقة» يفتح حجز خدمتها واسم النقطة في الملاحظات، ونقاط الميكانيكا
          العامة بلا زر.
        </p>
        <nav aria-label="الهيكل" style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", marginBottom: 16 }}>
          {BODY_TYPES.map((b) => (
            <Link
              key={b.key}
              href={{ pathname: "/styleguide/diagram", query: { body: b.key } }}
              scroll={false}
              aria-current={b.key === body ? "page" : undefined}
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                fontWeight: 600,
                color: b.key === body ? "var(--head)" : "var(--muted)",
                textDecoration: b.key === body ? "none" : "underline",
                textUnderlineOffset: 3,
              }}
            >
              {b.name}
            </Link>
          ))}
        </nav>

        <LazyDiagram shell={<DiagramShell body={body} bodyLabel={bodyName(body)} parts={parts} />} shellBody={body} body={body} bodyLabel={bodyName(body)} parts={parts} />

        <section style={{ marginTop: 44 }}>
          <h2 className="sec-title" style={{ marginBottom: 4 }}>
            مكانها في السيارة
          </h2>
          <p className="hint" style={{ marginBottom: 14 }}>
            رسم صغير زخرفي يوضع في رأس صفحة القطعة: السيارة كاملة والقطعة مضاءة والباقي هادئ.
          </p>
          <div className="card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, padding: 18 }}>
            <div style={{ flex: "0 1 320px", minWidth: 0 }}>
              <PartLocation body={body} zoneId={SAMPLE.zoneId} partKey={SAMPLE.partKey} />
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 17, color: "var(--head)" }}>{sampleName}</div>
              <div className="hint">مكانها: {zoneById(SAMPLE.zoneId).name}</div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
