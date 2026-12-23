"use client";

import Link from "next/link";
import { Fragment, useCallback, useId, useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { searchableArabic } from "@/lib/arabic-text";
import { useAdminHref } from "../shell/AdminHref";
import { AdminIcon } from "./AdminIcon";
import { FilterChip } from "./Chip";
import { EmptyState } from "./EmptyState";
import { Popover } from "./Popover";
import { SkeletonRows, LoadingState } from "./Skeleton";
import { addView, cleanViewName, parseViews, removeView, viewsKey, VIEWS_EVENT, writeViews, type SavedView, type ViewStorage } from "./saved-views";
import {
  applyTableState,
  chipCounts,
  coerceTableState,
  EMPTY_TABLE_STATE,
  isFiltered,
  nextSort,
  sameState,
  withFilter,
  type FilterGroupDef,
  type TableState,
} from "./table-state";
import { useToast } from "./Toast";

export type { FilterGroupDef, FilterChipDef, TableState } from "./table-state";

export interface DataTableColumn<Row> {
  key: string;
  /** ترويسة العمود، واسم الخلية في بطاقة الجوال */
  header: string;
  cell: (row: Row) => ReactNode;
  /**
   * مكان الخلية في بطاقة الجوال: title (أعلى البطاقة، ورابط الصف إن وُجد rowHref)، badge (طرف السطر
   * الأول)، sub (سطر هادئ تحته)، meta (اسم وقيمة، الافتراضي)، action (أزرار)، hidden (لا تظهر على
   * الجوال). عمود واحد title.
   */
  card?: "title" | "badge" | "sub" | "meta" | "action" | "hidden";
  /** أرقام: محاذاة للطرف وأرقام بعرض ثابت */
  numeric?: boolean;
  /** عرض العمود على الآيباد والكمبيوتر: «120px» أو «18%» */
  width?: string;
  /** يجعل العمود قابلاً للترتيب */
  sortValue?: (row: Row) => string | number | null | undefined;
  /** الترويسة لقارئ الشاشة فقط (عمود الإجراءات) */
  hideHeader?: boolean;
}

export interface DataTableProps<Row> {
  /** ثابت لكل جدول: مفتاح العروض المحفوظة على الجهاز («orders») */
  id: string;
  /** وصف الجدول لقارئ الشاشة */
  caption: string;
  /** null = يُحمَّل (هيكل تحميل) */
  rows: readonly Row[] | null;
  rowKey: (row: Row) => string;
  columns: readonly DataTableColumn<Row>[];
  /** مجموعات شرائح الفلاتر: في كل مجموعة شريحة واحدة أو «الكل» */
  filters?: readonly FilterGroupDef<Row>[];
  /** بحث داخل الجدول: match يأخذ النص مطبَّعاً (searchableArabic) */
  search?: { label?: string; placeholder?: string; match: (row: Row, normalizedQuery: string) => boolean };
  /** العروض المحفوظة على الجهاز (الافتراضي: مع الفلاتر أو البحث) */
  views?: boolean;
  /** فتح الصف: مسار داخل اللوحة («/orders/<id>»)، والبادئة تُضاف حسب السطح */
  rowHref?: (row: Row) => string | null | undefined;
  /** اسم الصف لقارئ الشاشة في زر التفاصيل: «TD-00042» */
  rowLabel?: (row: Row) => string;
  /** محتوى الصف المفتوح (زر تفاصيل في آخر الصف) */
  expand?: (row: Row) => ReactNode;
  /** live: يحتاج إجراءً الآن (آخر ساعتين)، muted: منتهٍ أو ملغي */
  rowTone?: (row: Row) => "live" | "muted" | null | undefined;
  /** الحالة الفارغة حين لا صفوف أصلاً (EmptyState تقول الخطوة التالية) */
  empty: ReactNode;
  /** حين تخفي الفلاتر كل الصفوف (الافتراضي: «ما فيه نتائج» وزر مسح الفلاتر) */
  emptyFiltered?: ReactNode;
  /** أزرار إضافية في شريط الأدوات (تصدير، إضافة) */
  toolbar?: ReactNode;
  footer?: ReactNode;
  initialState?: TableState;
  /** تحكم من الخارج (مثلاً مزامنة الفلاتر مع الرابط) */
  state?: TableState;
  onStateChange?: (state: TableState) => void;
}

/**
 * الجدول الموحد للوحة (برومت v3.0 §5.1): ترويسة ثابتة تحت الشريط العلوي، وفلاتر شرائح بعددها، وبحث
 * داخل الجدول، وترتيب بالضغط على الترويسة، وعروض محفوظة على الجهاز، وصف يُفتح بتفاصيله، ورابط للصف
 * كله، وبطاقات على الجوال (نفس الـDOM: الجدول يصير بطاقات بـCSS تحت 768)، وهيكل تحميل.
 *
 *   <DataTable id="orders" caption="الطلبات" rows={rows} rowKey={(r) => r.id}
 *     columns={[{ key: "code", header: "الرمز", card: "title", cell: (r) => r.code }, …]}
 *     filters={[{ key: "kind", label: "النوع", chips: [{ key: "parts", label: "قطع", test: (r) => r.kind === "parts" }] }]}
 *     rowHref={(r) => `/orders/${r.id}`}
 *     empty={<EmptyState title="ما وصلت طلبات بعد">…</EmptyState>} />
 */
export function DataTable<Row>({
  id,
  caption,
  rows,
  rowKey,
  columns,
  filters,
  search,
  views,
  rowHref,
  rowLabel,
  expand,
  rowTone,
  empty,
  emptyFiltered,
  toolbar,
  footer,
  initialState,
  state: controlled,
  onStateChange,
}: DataTableProps<Row>) {
  const href = useAdminHref();
  const baseId = useId();
  const [inner, setInner] = useState<TableState>(initialState ?? EMPTY_TABLE_STATE);
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set());
  const state = controlled ?? inner;
  const groups = useMemo(() => filters ?? [], [filters]);
  const showViews = views ?? (groups.length > 0 || !!search);

  const setState = useCallback(
    (next: TableState) => {
      if (!controlled) setInner(next);
      onStateChange?.(next);
    },
    [controlled, onStateChange],
  );

  const logic = useMemo(() => ({ groups, match: search?.match, columns, normalize: searchableArabic }), [groups, search, columns]);
  const visible = useMemo(() => (rows ? applyTableState(rows, state, logic) : null), [rows, state, logic]);
  const counts = useMemo(() => (rows && groups.length > 0 ? chipCounts(rows, state, logic) : null), [rows, state, logic, groups.length]);
  const filtered = isFiltered(state);

  function toggleRow(key: string) {
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const searchId = `${baseId}-q`;
  const colCount = columns.length + (expand ? 1 : 0);

  return (
    <div className="adm-dt">
      {search || showViews || toolbar ? (
        <div className="adm-dt-tools">
          {search ? (
            <div className="adm-dt-search">
              <label htmlFor={searchId} className="visually-hidden">
                {search.label ?? `ابحث في ${caption}`}
              </label>
              <AdminIcon name="search" size={18} />
              <input
                id={searchId}
                type="search"
                className="input"
                value={state.q}
                placeholder={search.placeholder ?? "ابحث…"}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                onChange={(e) => setState({ ...state, q: e.target.value })}
              />
            </div>
          ) : null}
          {showViews ? <ViewsMenu tableId={id} state={state} onApply={setState} /> : null}
          {toolbar ? <div className="adm-dt-extra">{toolbar}</div> : null}
        </div>
      ) : null}

      {groups.map((group) => {
        const chosen = state.filters[group.key];
        return (
          <div key={group.key} className="layers adm-dt-chips" role="group" aria-label={group.label}>
            <FilterChip pressed={!chosen} onClick={() => setState(withFilter(state, group.key, null))} count={counts?.[group.key]?.[""]}>
              {group.allLabel ?? "الكل"}
            </FilterChip>
            {group.chips.map((chip) => (
              <FilterChip
                key={chip.key}
                pressed={chosen === chip.key}
                onClick={() => setState(withFilter(state, group.key, chosen === chip.key ? null : chip.key))}
                count={counts?.[group.key]?.[chip.key]}
              >
                {chip.label}
              </FilterChip>
            ))}
          </div>
        );
      })}

      <p className="adm-dt-count" aria-live="polite">
        {rows && visible ? (filtered ? `يظهر ${visible.length} من ${rows.length}` : `${rows.length} في القائمة`) : ""}
      </p>

      {rows === null || visible === null ? (
        <LoadingState label={`جارٍ تحميل ${caption}…`}>
          <SkeletonRows rows={6} cols={Math.min(columns.length, 5)} />
        </LoadingState>
      ) : rows.length === 0 ? (
        empty
      ) : visible.length === 0 ? (
        (emptyFiltered ?? (
          <EmptyState
            icon="search"
            title="ما فيه نتائج بهذي الفلاتر"
            compact
            actions={
              <button type="button" className="btn btn-secondary" onClick={() => setState({ ...EMPTY_TABLE_STATE, sort: state.sort })}>
                امسح الفلاتر
              </button>
            }
          >
            غيّر الفلاتر أو امسحها لترى كل القائمة.
          </EmptyState>
        ))
      ) : (
        // الجدول الذي لا يكفيه العرض يتمرر داخل صندوقه فلا تتمرر الصفحة كلها (القرار 373، وقواعده في admin.css)
        <div className="adm-dt-box" ref={watchOverflow}>
        <table className="adm-dt-table" role="table">
          <caption className="visually-hidden">{caption}</caption>
          <thead role="rowgroup">
            <tr role="row">
              {columns.map((col) => {
                const sorted = state.sort?.key === col.key ? state.sort.dir : null;
                return (
                  <th
                    key={col.key}
                    role="columnheader"
                    scope="col"
                    style={col.width ? { width: col.width } : undefined}
                    className={col.numeric ? "is-num" : undefined}
                    aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                  >
                    {col.sortValue ? (
                      <button type="button" className="adm-dt-sort" onClick={() => setState({ ...state, sort: nextSort(state.sort, col.key) })}>
                        {col.header}
                        <AdminIcon name={sorted === "asc" ? "chevronUp" : sorted === "desc" ? "chevronDown" : "arrowUpDown"} size={14} />
                      </button>
                    ) : col.hideHeader ? (
                      <span className="visually-hidden">{col.header}</span>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {expand ? (
                <th role="columnheader" scope="col" className="adm-dt-x">
                  <span className="visually-hidden">التفاصيل</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {visible.map((row) => {
              const key = rowKey(row);
              const open = openRows.has(key);
              const detailId = `${baseId}-d-${key}`;
              const link = rowHref?.(row);
              const tone = rowTone?.(row) ?? undefined;
              return (
                <Fragment key={key}>
                  <tr role="row" className={`adm-dt-row${open ? " is-open" : ""}`} data-tone={tone}>
                    {columns.map((col) => {
                      const card = col.card ?? "meta";
                      const content = col.cell(row);
                      return (
                        <td key={col.key} role="cell" data-card={card} className={col.numeric ? "is-num" : undefined}>
                          {card === "meta" ? (
                            <span className="adm-dt-lbl" aria-hidden="true">
                              {col.header}
                            </span>
                          ) : null}
                          {card === "title" && link ? (
                            <Link href={href(link)} className="adm-dt-link">
                              {content}
                            </Link>
                          ) : (
                            <span className="adm-dt-val">{content}</span>
                          )}
                        </td>
                      );
                    })}
                    {expand ? (
                      <td role="cell" data-card="toggle" className="adm-dt-x">
                        <button
                          type="button"
                          className="icon-btn adm-dt-toggle"
                          aria-expanded={open}
                          aria-controls={open ? detailId : undefined}
                          aria-label={`${open ? "أخفِ" : "اعرض"} تفاصيل ${rowLabel?.(row) ?? "الصف"}`}
                          onClick={() => toggleRow(key)}
                        >
                          <AdminIcon name="chevronDown" size={18} />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                  {expand && open ? (
                    <tr role="row" className="adm-dt-detail" id={detailId}>
                      <td role="cell" colSpan={colCount}>
                        {expand(row)}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        </div>
      )}

      {footer}
    </div>
  );
}

/* — العروض المحفوظة على الجهاز — */

/**
 * يعلّم صندوق الجدول بـ`data-scroll-x` حين يكون الجدول أعرض منه، فيتمرر الجدول داخل صندوقه (admin.css).
 * القياس لا يتأثر بالعلامة نفسها: الجدول لا ينكمش دون أقل عرض لأعمدته، وعرض الصندوق من حاويته. والجدول
 * الذي يكفيه العرض يبقى بلا صندوق تمرير، فيبقى رأسه لاصقاً تحت الشريط (اللاصق لا يعمل داخل حاوية تمرير).
 */
function watchOverflow(box: HTMLDivElement | null): (() => void) | undefined {
  const table = box?.firstElementChild;
  if (!box || !(table instanceof HTMLElement) || typeof ResizeObserver === "undefined") return undefined;
  const measure = () => box.toggleAttribute("data-scroll-x", table.offsetWidth - box.clientWidth > 1);
  const observer = new ResizeObserver(measure);
  observer.observe(box);
  observer.observe(table);
  measure();
  return () => observer.disconnect();
}

function safeStorage(): ViewStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function subscribeViews(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(VIEWS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(VIEWS_EVENT, onChange);
  };
}

/** النص المخزّن نفسه لقطةً (نص ثابت المرجع)، والتحليل بعده */
function useSavedViews(tableId: string): SavedView<TableState>[] {
  const read = useCallback(() => {
    try {
      return safeStorage()?.getItem(viewsKey(tableId)) ?? null;
    } catch {
      return null;
    }
  }, [tableId]);
  const raw = useSyncExternalStore(subscribeViews, read, () => null);
  return useMemo(() => parseViews<unknown>(raw).map((v) => ({ ...v, state: coerceTableState(v.state) })), [raw]);
}

function persist(tableId: string, views: readonly SavedView<TableState>[]): boolean {
  const ok = writeViews(safeStorage(), tableId, views);
  window.dispatchEvent(new Event(VIEWS_EVENT));
  return ok;
}

function newViewId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }
}

function ViewsMenu({ tableId, state, onApply }: { tableId: string; state: TableState; onApply: (state: TableState) => void }) {
  const views = useSavedViews(tableId);
  const toast = useToast();
  const nameId = useId();
  const [name, setName] = useState("");
  const active = views.find((v) => sameState(v.state, state)) ?? null;
  const canSave = cleanViewName(name) !== "" && isFiltered(state);

  function save(e: FormEvent) {
    e.preventDefault();
    const clean = cleanViewName(name);
    if (!clean || !isFiltered(state)) return;
    const ok = persist(tableId, addView(views, { id: newViewId(), name: clean, state, now: new Date().toISOString() }));
    setName("");
    toast.show(ok ? { message: `انحفظ العرض «${clean}» على هذا الجهاز`, tone: "success" } : { message: "ما انحفظ العرض: التخزين على هذا الجهاز غير متاح.", tone: "error" });
  }

  function remove(view: SavedView<TableState>) {
    persist(tableId, removeView(views, view.id));
    toast.show({
      message: `انحذف العرض «${view.name}»`,
      undo: {
        onUndo: () => {
          const current = parseViews<unknown>(safeStorage()?.getItem(viewsKey(tableId)) ?? null).map((v) => ({ ...v, state: coerceTableState(v.state) }));
          persist(tableId, addView(current, { id: view.id, name: view.name, state: view.state, now: view.created_at }));
        },
      },
    });
  }

  return (
    <Popover
      className="adm-views"
      summaryClassName="btn btn-secondary adm-views-btn"
      label={active ? `العروض المحفوظة، الحالي: ${active.name}` : "العروض المحفوظة"}
      summary={
        <>
          <AdminIcon name="bookmark" size={18} />
          <span className="adm-views-name">{active ? active.name : "العروض"}</span>
          <AdminIcon name="chevronDown" size={16} />
        </>
      }
    >
      {(close) => (
        <div className="adm-views-panel">
          <p className="adm-pop-title adm-views-title">العروض المحفوظة على هذا الجهاز</p>
          <ul className="adm-views-list">
            <li>
              <button
                type="button"
                className="adm-pop-item"
                aria-pressed={!isFiltered(state)}
                onClick={() => {
                  onApply({ ...EMPTY_TABLE_STATE, sort: state.sort });
                  close();
                }}
              >
                الكل بلا فلاتر
              </button>
            </li>
            {views.map((view) => (
              <li key={view.id} className="adm-views-row">
                <button
                  type="button"
                  className="adm-pop-item"
                  aria-pressed={active?.id === view.id}
                  onClick={() => {
                    onApply(view.state);
                    close();
                  }}
                >
                  {view.name}
                </button>
                <button type="button" className="icon-btn adm-views-del" aria-label={`احذف العرض ${view.name}`} onClick={() => remove(view)}>
                  <AdminIcon name="trash" size={16} />
                </button>
              </li>
            ))}
          </ul>
          <form className="adm-views-save" onSubmit={save}>
            <label htmlFor={nameId} className="label">
              احفظ الفلاتر الحالية باسم
            </label>
            <div className="adm-views-save-row">
              <input
                id={nameId}
                className="input"
                value={name}
                maxLength={40}
                autoComplete="off"
                placeholder="مثل: قطع بانتظار الدفع…"
                onChange={(e) => setName(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={!canSave}>
                احفظ
              </button>
            </div>
            {!isFiltered(state) ? <p className="hint">اختر فلتراً أولاً، ثم احفظه باسم.</p> : null}
          </form>
        </div>
      )}
    </Popover>
  );
}
