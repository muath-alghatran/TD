import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { OwnerPending, PolicyPage, PolicySection } from "@/components/policy/PolicyPage";
import { CENTER } from "@/lib/center-info";
import { listGrades, listWarrantyRules, getPartsCatalog } from "@/lib/data";
import { WARRANTY_PENDING_LINE } from "@/lib/data/warranty";
import { monthsWord } from "@/lib/format";

export const metadata: Metadata = pageMetadata({
  title: "سياسة الضمان",
  description: `مسودة سياسة الضمان في ${CENTER.legalName}: ضمان مكتوب يشمل القطعة والتركيب معاً، ومدته حسب القطعة وجودتها.`,
  path: "/warranty",
});

export default async function WarrantyPolicyPage() {
  const [rules, grades, catalog] = await Promise.all([listWarrantyRules(), listGrades(), getPartsCatalog()]);
  // المدد من src/data/warranty-rules.ts: الجدول يظهر حين تتحدد مدة واحدة على الأقل
  const anySet = rules.some((r) => r.months !== null);
  return (
    <PolicyPage title="سياسة الضمان" intro="ضمان مكتوب يشمل القطعة والتركيب معاً، ومدته حسب القطعة وجودتها.">
      <PolicySection title="المدد الحالية">
        {anySet ? (
          <div className="card policy-table-wrap">
            <table className="prog-table">
              <thead>
                <tr>
                  <th scope="col">فئة القطعة</th>
                  {grades.map((g) => (
                    <th key={g.key} scope="col">
                      {g.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {catalog.categories.map((c) => (
                  <tr key={c.key}>
                    <th scope="row">{c.name}</th>
                    {grades.map((g) => {
                      const months = rules.find((r) => r.category_key === c.key && r.grade_key === g.key)?.months ?? null;
                      return <td key={g.key}>{months !== null ? monthsWord(months) : WARRANTY_PENDING_LINE}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>{WARRANTY_PENDING_LINE}.</p>
        )}
      </PolicySection>
      <PolicySection title="يشمل">
        <p>القطعة والتركيب عندنا في المركز، ومكتوب في الكشفية اللي تستلمها مع سيارتك.</p>
      </PolicySection>
      <PolicySection title="ما يشمل">
        <p>
          <OwnerPending>الاستثناءات يحددها المالك</OwnerPending>.
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
