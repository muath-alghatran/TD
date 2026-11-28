import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { PartCategoryRow, PartTypeRow } from "@/lib/data/parts";
import type { DiagramZone, ZoneGroup } from "@/lib/diagram-zones";
import { typesWord } from "@/lib/format";

/**
 * مخطط السيارة — المستوى الثاني (docs/brief-v1.2.md، المرحلة 3): قطع النقطة المختارة مجموعةً
 * بفئاتها من كتالوج القطع. كل قطعة رابط يفتح بطاقتها (‎?part=‎) ويحفظ النقطة في الرابط (‎&zone=‎)
 * حتى يرجع العميل إليها. بلا أسعار: السعر يتأكد في رسالة التأكيد كما في الكتالوج.
 */
export function VehicleDiagramLevel2({ zone, groups }: { zone: DiagramZone; groups: ZoneGroup<PartCategoryRow, PartTypeRow>[] }) {
  const count = groups.reduce((n, group) => n + group.types.length, 0);

  return (
    <section className="zone-parts" aria-labelledby="zone-parts-title">
      <div className="zone-parts-hd">
        <h3 id="zone-parts-title" className="zone-parts-title" tabIndex={-1}>
          {zone.name}
        </h3>
        <span className="zone-parts-count">{typesWord(count)}</span>
      </div>
      <div className="pcat-list">
        {groups.map(({ category, types }) => (
          <section key={category.key} className="pcat-group" aria-labelledby={`zone-cat-${category.key}`}>
            <h4 id={`zone-cat-${category.key}`} className="pcat-group-name">
              {category.name}
            </h4>
            <ul>
              {types.map((type) => (
                <li key={type.key}>
                  <Link href={`/parts?part=${type.key}&zone=${zone.id}`} className="pcat-type" scroll>
                    <span className="pcat-type-name">{type.name}</span> <span className="pcat-type-price">السعر عند التأكيد</span>
                    <Icon name="chevronLeft" size={16} className="pcat-go" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
