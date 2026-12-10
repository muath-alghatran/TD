import type { Metadata } from "next";
import { PageHead } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { DashLightGrid } from "@/components/symptoms/DashLightGrid";
import { SymptomHashOpener } from "@/components/symptoms/SymptomHashOpener";
import { SymptomList } from "@/components/symptoms/SymptomList";
import { CENTER } from "@/lib/center-info";
import { groupSymptoms, listDashLights, listServices, listSymptoms } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import "./symptoms.css";

const TITLE = "وش تحس في سيارتك؟";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: `اختر اللي تحسه في سيارتك، ونقول لك الأقرب والخدمة اللي تناسبه في ${CENTER.legalName}: السيارة تسحب، طقطقة عند المطبات، ما تشتغل، المكيف ما يبرد، ومعها دليل لمبات الطبلون.`,
  path: "/symptoms",
});

export default async function SymptomsPage() {
  const [symptoms, lights, services] = await Promise.all([listSymptoms(), listDashLights(), listServices()]);
  const serviceBySlug = Object.fromEntries(services.map((s) => [s.slug, s]));
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <main id="main" className="screen">
          <div className="page sym-page">
            <PageHead title={TITLE} />
            <p className="lead-note sym-lead">
              اختر اللي تحسه، ونقول لك الأقرب والخدمة اللي تناسبه. كلامنا احتمال مو تشخيص: الأقرب كذا، ونأكده بالفحص.
            </p>
            <SymptomList groups={groupSymptoms(symptoms)} services={serviceBySlug} />
            <DashLightGrid lights={lights} />
          </div>
        </main>
        <SymptomHashOpener />
      </PageTransition>
    </>
  );
}
