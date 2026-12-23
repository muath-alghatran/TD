"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AdminIcon } from "../kit/AdminIcon";
import { Dialog } from "../kit/Dialog";
import { useAdminHref } from "./AdminHref";
import { buildSearchQuery, intentHint, searchSections, sourceAccepts, type AdminSearchResult, type AdminSearchSource, type SearchableSection } from "./search";

interface RemoteState {
  /** نص الاستعلام الذي تخصه النتيجة (القديم يُهمل) */
  text: string;
  status: "loading" | "done" | "error";
  results: AdminSearchResult[];
}

interface Group {
  id: string;
  label: string;
  status: RemoteState["status"];
  results: AdminSearchResult[];
}

/**
 * البحث الشامل (برومت v3.0 §5.1): نافذة بحث بنمط combobox/listbox. يفتحها «/» أو Ctrl+K (وCmd+K)
 * من أي صفحة، وزر البحث في الشريط العلوي. الأسهم تنقل بين النتائج والخانة باقية في التركيز، وEnter
 * يفتح، وEscape يغلق ويرجع التركيز. بلا نص: الأقسام للتنقل السريع. مصادر الخادم (searchSources) تُنادى
 * بعد توقف الكتابة 180ms، وكل مصدر بمجموعته وحالته، والنتيجة القديمة لنص سابق لا تظهر.
 */
export function CommandPalette({
  open,
  onClose,
  sections,
  sources,
}: {
  open: boolean;
  onClose: () => void;
  sections: readonly SearchableSection[];
  sources: readonly AdminSearchSource[];
}) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} variant="palette" className="adm-cmd-dlg">
      <PaletteBody titleId={titleId} sections={sections} sources={sources} onClose={onClose} />
    </Dialog>
  );
}

function PaletteBody({
  titleId,
  sections,
  sources,
  onClose,
}: {
  titleId: string;
  sections: readonly SearchableSection[];
  sources: readonly AdminSearchSource[];
  onClose: () => void;
}) {
  const base = useId();
  const router = useRouter();
  const href = useAdminHref();
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<Record<string, RemoteState>>({});
  const query = useMemo(() => buildSearchQuery(text), [text]);
  const deferred = useDeferredValue(query);
  const seq = useRef(0);

  useEffect(() => {
    const accepted = sources.filter((s) => sourceAccepts(s, deferred));
    seq.current += 1;
    const run = seq.current;
    if (accepted.length === 0) return;
    const timer = window.setTimeout(() => {
      const mark = (id: string, next: RemoteState) => {
        if (seq.current === run) setRemote((prev) => ({ ...prev, [id]: next }));
      };
      for (const source of accepted) {
        mark(source.id, { text: deferred.text, status: "loading", results: [] });
        source.search(deferred).then(
          (results) => mark(source.id, { text: deferred.text, status: "done", results: results.slice(0, 8) }),
          () => mark(source.id, { text: deferred.text, status: "error", results: [] }),
        );
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [deferred, sources]);

  const groups: Group[] = useMemo(() => {
    const list: Group[] = [{ id: "sections", label: "الأقسام", status: "done", results: searchSections(query, sections) }];
    for (const source of sources) {
      if (!sourceAccepts(source, query)) continue;
      const state = remote[source.id];
      const current = state && state.text === query.text ? state : null;
      list.push({ id: source.id, label: source.label, status: current?.status ?? "loading", results: current?.results ?? [] });
    }
    return list;
  }, [query, sections, sources, remote]);

  const options = useMemo(() => {
    let flat = 0;
    return groups.flatMap((g) =>
      g.results.map((r) => ({ ...r, group: g.id, flat: flat++, optionId: `${base}-o-${g.id}-${r.id}`.replace(/[^a-zA-Z0-9_-]/g, "_") })),
    );
  }, [groups, base]);
  const activeIndex = options.length === 0 ? -1 : Math.min(active, options.length - 1);
  const activeOption = activeIndex >= 0 ? options[activeIndex] : null;
  const loading = groups.filter((g) => g.status === "loading").map((g) => g.label);
  const failed = groups.filter((g) => g.status === "error").map((g) => g.label);
  const hint = query.text ? intentHint(query.intent) : null;
  const listId = `${base}-list`;

  useEffect(() => {
    if (activeOption) document.getElementById(activeOption.optionId)?.scrollIntoView({ block: "nearest" });
  }, [activeOption]);

  function go(result: AdminSearchResult) {
    router.push(href(result.href));
    onClose();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      // خانة type=search في كروم تمسح نصها بأول Escape ولا تغلق النافذة: نغلق من أول ضغطة كما يعد التوثيق
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (options.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((activeIndex + step + options.length) % options.length);
    } else if (e.key === "Enter") {
      if (activeOption) {
        e.preventDefault();
        go(activeOption);
      }
    } else if ((e.key === "Home" || e.key === "End") && e.ctrlKey && options.length > 0) {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : options.length - 1);
    }
  }

  return (
    <div className="adm-cmd">
      <h2 id={titleId} className="visually-hidden">
        البحث الشامل
      </h2>
      <div className="adm-cmd-field">
        <AdminIcon name="search" size={20} />
        <input
          type="search"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-activedescendant={activeOption?.optionId}
          aria-autocomplete="list"
          aria-label="ابحث برمز الطلب أو الجوال أو رقم التتبع أو القطعة أو اسم القسم"
          className="adm-cmd-input"
          placeholder="رمز الطلب TD-، الجوال، رقم التتبع، القطعة…"
          value={text}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          data-autofocus
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" className="icon-btn adm-cmd-close" aria-label="أغلق البحث" onClick={onClose}>
          <AdminIcon name="x" size={18} />
        </button>
      </div>

      <p className="adm-cmd-status" role="status" aria-live="polite">
        {hint ? <span>{hint}</span> : null}
        {loading.length > 0 ? <span>جارٍ البحث في {loading.join(" و")}…</span> : null}
        {failed.length > 0 ? <span>تعذّر البحث في {failed.join(" و")}. جرّب مرة ثانية.</span> : null}
      </p>

      <div className="adm-cmd-results" id={listId} role="listbox" aria-label="نتائج البحث">
        {groups.map((group) => {
          const own = options.filter((o) => o.group === group.id);
          return own.length === 0 ? null : (
            <div key={group.id} role="group" aria-labelledby={`${listId}-${group.id}`} className="adm-cmd-group">
              <div id={`${listId}-${group.id}`} role="presentation" className="adm-cmd-group-title">
                {group.label}
              </div>
              {own.map((option) => {
                const selected = option.flat === activeIndex;
                return (
                  <div
                    key={option.optionId}
                    id={option.optionId}
                    role="option"
                    aria-selected={selected}
                    className="adm-cmd-opt"
                    onClick={() => go(option)}
                    onPointerMove={() => {
                      if (!selected) setActive(option.flat);
                    }}
                  >
                    <span className="tile-ic adm-cmd-ic" aria-hidden="true">
                      <AdminIcon name={option.icon ?? "search"} size={18} strokeWidth={1.75} />
                    </span>
                    <span className="adm-cmd-opt-text">
                      <b>{option.title}</b>
                      {option.subtitle ? <span>{option.subtitle}</span> : null}
                    </span>
                    {option.badge ? <span className="tag adm-cmd-badge">{option.badge}</span> : null}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {options.length === 0 && loading.length === 0 ? (
        <p className="adm-cmd-empty">
          ما فيه نتائج لـ «{query.text}». جرّب رمز الطلب كاملاً مثل <span className="t-data">TD-00042</span>، أو رقم الجوال، أو اسم القسم.
        </p>
      ) : null}

      <div className="adm-cmd-foot" aria-hidden="true">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> للتنقل
        </span>
        <span>
          <kbd>Enter</kbd> للفتح
        </span>
        <span>
          <kbd>Esc</kbd> للإغلاق
        </span>
      </div>
    </div>
  );
}
