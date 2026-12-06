import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import {
  categoriesOfSystem,
  commonTypes,
  typesOfCategory,
  type PartCategoryRow,
  type PartSystemKey,
  type PartSystemRow,
  type PartTypeRow,
} from "@/lib/data/parts";
import { typesWord } from "@/lib/format";
import { PartShape } from "./PartShape";

/** رابط صفحة القطعة */
export function partHref(key: string): string {
  return `/parts/${key}`;
}

/**
 * يُظهر قسماً من الأنظمة وينقل التركيز له: الفئة المسماة تُفتح (حتى لو طواها العميل بيده، فخاصية
 * open لا تتغير قيمتها عند React ولا يعيد كتابتها) وتصعد لأعلى الشاشة لتظهر قطعها تحت اسمها،
 * وإلا عنوان النظام. يُنادى بعد تغيّر الرابط، ومن نتيجة البحث التي رابطها هو الرابط الحالي.
 */
export function revealSection(systemKey: string, categoryKey: string | null) {
  const details = categoryKey ? document.getElementById(`pcat-${categoryKey}`) : null;
  if (details instanceof HTMLDetailsElement) {
    details.open = true;
    details.querySelector<HTMLElement>(":scope > summary")?.focus({ preventScroll: true });
    details.scrollIntoView({ block: "start" });
    return;
  }
  const title = document.getElementById(`sys-${systemKey}-title`);
  title?.focus({ preventScroll: true });
  title?.scrollIntoView({ block: "nearest" });
}

/**
 * الأنظمة الأربعة كبلاطات بأيقونات — نفس بلاطات «ماذا تحتاج اليوم؟» في الرئيسية (بطاقات في الفاتح
 * وصفوف في الليلي بالرموز). في المتصفح كل بلاطة رابط ‎?system=‎ يفتح فئات النظام تحت البلاطات
 * (والمفتوح يُقفل بضغطة ثانية)، وبدون JavaScript رابط لقسم النظام في نفس الصفحة.
 */
export function SystemTiles({
  systems,
  selected,
  anchors = false,
}: {
  systems: PartSystemRow[];
  selected?: PartSystemKey | null;
  /** روابط لأقسام الصفحة بدل ‎?system=‎ — للعرض الثابت */
  anchors?: boolean;
}) {
  return (
    <ul className="svc-board sys-tiles">
      {systems.map((s) => {
        const inner = (
          <>
            <span className="tile-ic svc-ic">
              <Icon name={s.icon} size={22} strokeWidth={1.75} />
            </span>
            <span className="svc-text">
              <span className="svc-name">{s.name}</span> <span className="svc-hint">{s.hint}</span>
            </span>
            <Icon name="chevronDown" size={18} strokeWidth={2} className="svc-go sys-tile-go" />
          </>
        );
        return (
          <li key={s.key}>
            {anchors ? (
              <a href={`#sys-${s.key}`} className="card svc-cell sys-tile">
                {inner}
              </a>
            ) : (
              <Link
                href={selected === s.key ? "/parts" : `/parts?system=${s.key}`}
                scroll={false}
                className="card svc-cell sys-tile"
                aria-current={selected === s.key ? "true" : undefined}
              >
                {inner}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PartRows({ types }: { types: PartTypeRow[] }) {
  return (
    <ul>
      {types.map((t) => (
        <li key={t.key}>
          <Link href={partHref(t.key)} className="pcat-type">
            <span className="part-row-ic">
              <PartShape glyph={t.glyph} system={t.system} size={30} />
            </span>
            <span className="pcat-type-name">{t.name}</span>
            {t.synonyms[0] && <span className="pcat-type-also">{t.synonyms[0]}</span>}
            <Icon name="chevronLeft" size={16} className="pcat-go" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * نظام مفتوح: فئاته ثم قطعها. النظام بفئة واحدة يعرض قطعها مباشرة، وغيره فئاته قابلة للطي
 * والأولى مفتوحة، أو الفئة التي يسميها الرابط (openCategory). allOpen للعرض الثابت: كلها مفتوحة.
 */
export function SystemPanel({
  system,
  categories,
  types,
  allOpen = false,
  openCategory = null,
}: {
  system: PartSystemRow;
  categories: PartCategoryRow[];
  types: PartTypeRow[];
  allOpen?: boolean;
  openCategory?: string | null;
}) {
  const own = categoriesOfSystem(categories, system.key);
  return (
    <section id={`sys-${system.key}`} className="sys-panel" aria-labelledby={`sys-${system.key}-title`}>
      <h3 id={`sys-${system.key}-title`} className="sys-panel-title" tabIndex={-1}>
        {system.name}
      </h3>
      {own.length === 1 ? (
        <div className="pcat pcat-flat">
          <PartRows types={typesOfCategory(types, own[0].key)} />
        </div>
      ) : (
        <div className="pcat-list">
          {own.map((c, i) => {
            const list = typesOfCategory(types, c.key);
            return (
              <details key={c.key} id={`pcat-${c.key}`} className="pcat" open={allOpen || (openCategory ? c.key === openCategory : i === 0)}>
                <summary>
                  <span className="pcat-name">{c.name}</span>
                  <span className="pcat-count">{typesWord(list.length)}</span>
                  <Icon name="chevronDown" size={18} className="pcat-chev" />
                </summary>
                <PartRows types={list} />
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** «القطع الشائعة»: صف واحد يُسحب أفقياً */
export function CommonRow({ types }: { types: PartTypeRow[] }) {
  const common = commonTypes(types);
  if (common.length === 0) return null;
  return (
    <section className="parts-sec" aria-labelledby="common-title">
      <h2 id="common-title" className="sec-title">
        القطع الشائعة
      </h2>
      <ul className="common-row">
        {common.map((t) => (
          <li key={t.key}>
            <Link href={partHref(t.key)} className="card common-chip">
              <span className="tile-ic">
                <PartShape glyph={t.glyph} system={t.system} size={34} />
              </span>
              <span className="common-chip-name">{t.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * المحتوى الثابت لصفحة القطع — يُعرض من الخادم كاملاً بلا «جارٍ التحميل…»، وهو ما يراه من لا
 * يعمل عنده JavaScript: الأنظمة الأربعة، والقطع الشائعة، ثم كل نظام بفئاته وقطعه. كل قطعة رابط
 * لصفحتها.
 */
export function PartsCatalog({ systems, categories, types }: { systems: PartSystemRow[]; categories: PartCategoryRow[]; types: PartTypeRow[] }) {
  return (
    <>
      <section className="parts-sec" aria-labelledby="systems-title">
        <h2 id="systems-title" className="sec-title">
          اختر النظام
        </h2>
        <SystemTiles systems={systems} anchors />
      </section>
      <CommonRow types={types} />
      <div className="parts-sec sys-panels">
        {systems.map((s) => (
          <SystemPanel key={s.key} system={s} categories={categories} types={types} allOpen />
        ))}
      </div>
    </>
  );
}
