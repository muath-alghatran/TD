"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { OUT_OF_SCOPE_MESSAGE, type PartTypeRow } from "@/lib/data/parts";
import { logDemandGap } from "@/lib/demand-gap";
import { createSearchGapTracker } from "@/lib/part-search-gap";
import { buildScopeIndex, searchInScope } from "@/lib/parts-scope";
import { buildPartNotFoundMessage, buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { partHref } from "./PartsCatalog";

/**
 * البحث الواحد في صفحة القطع، بأسماء السوق: أفضل تطابق والقريب منه، ورسالة خارج النطاق،
 * و«ما لقيتها؟ اسألنا» — والبحث الفاشل يُسجَّل. اختيار نتيجة يفتح صفحة القطعة.
 */
export function PartsSearch({
  types,
  outOfScopeTerms,
  vehicleLabel,
  initialQuery,
}: {
  types: PartTypeRow[];
  outOfScopeTerms: string[];
  vehicleLabel: string | null;
  initialQuery: string;
}) {
  const id = useId();
  const router = useRouter();
  const index = useMemo(() => buildScopeIndex(types), [types]);
  const [query, setQuery] = useState(initialQuery.slice(0, 80));
  const result = query.trim() ? searchInScope(query, index, outOfScopeTerms) : null;
  const tracker = useRef<ReturnType<typeof createSearchGapTracker> | null>(null);

  useEffect(() => {
    tracker.current = createSearchGapTracker({
      onGap: (text, reason) =>
        logDemandGap({ oemNumber: "", partName: "", make: "", model: "", year: 0, cityName: "", searchText: text, reason }),
    });
    return () => tracker.current?.leave();
  }, []);

  const matches = result ? [...(result.best ? [result.best] : []), ...result.near] : [];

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
            const r = next.trim() ? searchInScope(next, index, outOfScopeTerms) : null;
            tracker.current?.input(next, Boolean(r?.failed));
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
        {result && !result.outOfScope && matches.length > 0 && (
          <ul className="search-results" aria-label="نتائج البحث">
            {matches.map((m, i) => (
              <li key={m.type.key}>
                <button type="button" className="search-hit" onClick={() => pick(m.type.key)}>
                  <span>
                    <span className="search-hit-name">{m.type.name}</span>
                    {!m.matchedIsName && m.matchedText && <span className="search-hit-also"> «{m.matchedText}»</span>}
                  </span>
                  {i === 0 && result.best && <span className="tag tag-accent">أفضل تطابق</span>}
                  <Icon name="chevronLeft" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {result && !result.outOfScope && matches.length === 0 && (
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
