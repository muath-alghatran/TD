import Link from "next/link";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import type { PartCategoryRow, PartTypeRow } from "@/lib/data/parts";

/**
 * المحتوى الثابت لصفحة القطع — يُعرض من الخادم كاملاً بلا «جارٍ التحميل…»: القطع الشائعة ثم
 * الفئات بأنواعها. كل قطعة رابط ‎?part=‎ يفتح بطاقتها (يعمل حتى قبل تحميل JavaScript).
 */
export function PartsCatalog({ categories, types }: { categories: PartCategoryRow[]; types: PartTypeRow[] }) {
  const common = types.filter((t) => t.common);
  return (
    <>
      <section aria-labelledby="common-title" style={{ marginTop: 26 }}>
        <h2 id="common-title" className="sec-title">
          القطع الشائعة
        </h2>
        <ul className="common-parts">
          {common.map((t) => (
            <li key={t.key}>
              <Link href={`/parts?part=${t.key}`} className="blueprint common-part" scroll>
                <Corners />
                <span className="common-part-name">{t.name}</span>{" "}
                <span className="common-part-also">{t.synonyms[0] ?? ""}</span>
                <Icon name="chevronLeft" size={16} className="common-part-go" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="all-title" style={{ marginTop: 30 }}>
        <h2 id="all-title" className="sec-title">
          كل قطع الكهرباء والمكيف
        </h2>
        <p className="hint" style={{ marginTop: 6 }}>
          الجودتان: وكالة أو درجة أولى. السعر والتوافق مع سيارتك يتأكدان في رسالة التأكيد قبل أي دفع.
        </p>
        <div className="pcat-list">
          {categories.map((c) => {
            const list = types.filter((t) => t.category_key === c.key);
            return (
              <section key={c.key} className="pcat-group" aria-labelledby={`cat-${c.key}`}>
                <h3 id={`cat-${c.key}`} className="pcat-group-name">
                  {c.name}
                </h3>
                <ul>
                  {list.map((t) => (
                    <li key={t.key}>
                      <Link href={`/parts?part=${t.key}`} className="pcat-type" scroll>
                        <span className="pcat-type-name">{t.name}</span>{" "}
                        <span className="pcat-type-price">السعر عند التأكيد</span>
                        <Icon name="chevronLeft" size={16} className="pcat-go" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </section>
    </>
  );
}
