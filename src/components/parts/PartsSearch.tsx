"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { OUT_OF_SCOPE_MESSAGE, type PartCategoryRow, type PartSystemRow, type PartTypeRow, type SearchAliasRow } from "@/lib/data/parts";
import { logDemandGap } from "@/lib/demand-gap";
import { createSearchGapTracker } from "@/lib/part-search-gap";
import { buildScopeIndex, destinationTag, searchStore, sectionHref } from "@/lib/parts-scope";
import { buildPartNotFoundMessage, buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { partHref, revealSection } from "./PartsCatalog";

/**
 * البحث الواحد في صفحة القطع، بأسماء السوق: أفضل تطابق والقريب منه، ورسالة خارج النطاق،
 * و«ما لقيتها؟ اسألنا» — والبحث الفاشل يُسجَّل. اختيار نتيجة يفتح صفحة القطعة، واسم نظام أو فئة
 * («عضلات»، «فرامل») يعطي قسمه أول النتائج ويفتحه في الصفحة، وكلمة مكانها متجر المفاتيح أو الحجز
 * («ريموت»، «كمبيوتر») تعطي وجهتها رابطاً باسم الوجهة نفسها. الوجهة والقسم ورسالة خارج النطاق جواب،
 * فلا تُسجَّل بحثاً فاشلاً.
 */
export function PartsSearch({
  systems,
  categories,
  types,
  outOfScopeTerms,
  searchAliases,
  vehicleLabel,
  initialQuery,
  openSystem,
  openCategory,
}: {
  systems: PartSystemRow[];
  categories: PartCategoryRow[];
  types: PartTypeRow[];
  outOfScopeTerms: string[];
  /** كلمات توصل لقسم أو وجهة — للمطابقة فقط، ولا تُعرض */
  searchAliases: SearchAliasRow[];
  vehicleLabel: string | null;
  initialQuery: string;
  /** النظام والفئة المفتوحان الآن من الرابط */
  openSystem: string | null;
  openCategory: string | null;
}) {
  const id = useId();
  const router = useRouter();
  const index = useMemo(() => buildScopeIndex(types), [types]);
  const [query, setQuery] = useState(initialQuery.slice(0, 80));
  const source = useMemo(() => ({ systems, categories, outOfScopeTerms, searchAliases }), [systems, categories, outOfScopeTerms, searchAliases]);
  const result = query.trim() ? searchStore(query, index, source) : null;
  const tracker = useRef<ReturnType<typeof createSearchGapTracker> | null>(null);

  useEffect(() => {
    tracker.current = createSearchGapTracker({
      onGap: (text, reason) =>
        logDemandGap({ oemNumber: "", partName: "", make: "", model: "", year: 0, cityName: "", searchText: text, reason }),
    });
    return () => tracker.current?.leave();
  }, []);

  function pick(key: string) {
    tracker.current?.pick();
    router.push(partHref(key));
  }

  return (
    <section className="parts-sec parts-search" aria-label="البحث عن قطعة">
      <label className="label" htmlFor={`${id}-q`}>
        ابحث عن القطعة بالاسم اللي تعرفه
      </label>
      <div className="search-field">
        <Icon name="search" size={18} />
        <input
          id={`${id}-q`}
          name="q"
          className="input"
          type="search"
          value={query}
          placeholder="مثل: دينمو، مقص أمامي، قماش فرامل"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            tracker.current?.input(next, next.trim() ? searchStore(next, index, source).gap : false);
          }}
          onBlur={() => tracker.current?.leave()}
        />
      </div>

      <div aria-live="polite">
        {result?.outOfScope && (
          <div className="scope-note" role="status">
            <Icon name="info" size={18} />
            <span>{OUT_OF_SCOPE_MESSAGE}</span>
          </div>
        )}
        {result && !result.outOfScope && !result.failed && (
          <ul className="search-results" aria-label="نتائج البحث">
            {result.destinations.map((go) => (
              <li key={go.href}>
                <Link className="search-hit" href={go.href} onClick={() => tracker.current?.pick()}>
                  <span>
                    <span className="search-hit-name">{go.label}</span>
                    {go.hint && <span className="search-hit-also"> {go.hint}</span>}
                  </span>
                  <span className="tag">{destinationTag(go.href)}</span>
                  <Icon name="chevronLeft" size={16} />
                </Link>
              </li>
            ))}
            {result.sections.map((hit) => (
              <li key={`${hit.system}-${hit.category ?? ""}`}>
                <Link
                  className="search-hit"
                  href={sectionHref(hit)}
                  scroll={false}
                  onClick={() => {
                    tracker.current?.pick();
                    // القسم المفتوح أصلاً لا يتغير رابطه فلا يُنادى أثر الصفحة: يُظهَر من هنا
                    if (hit.system === openSystem && hit.category === openCategory) revealSection(hit.system, hit.category);
                  }}
                >
                  <span>
                    <span className="search-hit-name">{hit.name}</span>
                    {hit.within && <span className="search-hit-also"> في {hit.within}</span>}
                  </span>
                  <span className="tag">قسم</span>
                  <Icon name="chevronDown" size={16} />
                </Link>
              </li>
            ))}
            {result.parts.map((m, i) => (
              <li key={m.type.key}>
                <button type="button" className="search-hit" onClick={() => pick(m.type.key)}>
                  <span>
                    <span className="search-hit-name">{m.type.name}</span>
                    {!m.matchedIsName && m.matchedText && <span className="search-hit-also"> «{m.matchedText}»</span>}
                  </span>
                  {i === 0 && result.hasBest && <span className="tag tag-accent">أفضل تطابق</span>}
                  <Icon name="chevronLeft" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {result?.failed && (
          <div className="scope-note" role="status">
            <Icon name="search" size={18} />
            <span>
              ما لقينا «{query.trim()}». اكتبها بطريقة ثانية، أو{" "}
              <a
                className="sec-link"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => tracker.current?.notFound()}
                href={buildWhatsAppLink(
                  buildPartNotFoundMessage({ vehicle: vehicleLabel ? { label: vehicleLabel, vin: "" } : null, searchText: query.trim() }),
                )}
              >
                اسألنا على واتساب
              </a>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
