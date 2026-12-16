/**
 * حالة DataTable ومنطقها الصافي: فلاتر الشرائح (مجموعات، في كل مجموعة شريحة واحدة أو «الكل»)، والبحث
 * داخل الجدول، والترتيب. الحالة نفسها هي «العرض» الذي يُحفظ على الجهاز.
 */

export interface TableSort {
  key: string;
  dir: "asc" | "desc";
}

export interface TableState {
  /** مجموعة ← شريحة مختارة. المجموعة الغائبة = «الكل» */
  filters: Readonly<Record<string, string>>;
  q: string;
  sort: TableSort | null;
}

export const EMPTY_TABLE_STATE: TableState = Object.freeze({ filters: Object.freeze({}), q: "", sort: null });

export interface FilterChipDef<Row> {
  key: string;
  label: string;
  test: (row: Row) => boolean;
}

export interface FilterGroupDef<Row> {
  key: string;
  /** اسم المجموعة لقارئ الشاشة: «النوع»، «المرحلة» */
  label: string;
  /** نص شريحة «الكل» (الافتراضي «الكل») */
  allLabel?: string;
  chips: readonly FilterChipDef<Row>[];
}

export interface SortableColumn<Row> {
  key: string;
  sortValue?: (row: Row) => string | number | null | undefined;
}

export interface TableLogic<Row> {
  groups?: readonly FilterGroupDef<Row>[];
  /** البحث داخل الجدول: النص مطبَّع (searchableArabic) */
  match?: (row: Row, normalizedQuery: string) => boolean;
  columns?: readonly SortableColumn<Row>[];
  normalize?: (text: string) => string;
}

function chipOf<Row>(group: FilterGroupDef<Row>, key: string | undefined): FilterChipDef<Row> | null {
  return key ? (group.chips.find((c) => c.key === key) ?? null) : null;
}

/** يمر الصف بفلاتر المجموعات (عدا skipGroup) والبحث */
function passes<Row>(row: Row, state: TableState, logic: TableLogic<Row>, skipGroup: string | null, q: string): boolean {
  for (const group of logic.groups ?? []) {
    if (group.key === skipGroup) continue;
    const chip = chipOf(group, state.filters[group.key]);
    if (chip && !chip.test(row)) return false;
  }
  if (q && logic.match && !logic.match(row, q)) return false;
  return true;
}

function compareValues(a: string | number | null | undefined, b: string | number | null | undefined): number {
  const aNil = a === null || a === undefined || a === "";
  const bNil = b === null || b === undefined || b === "";
  if (aNil || bNil) return aNil === bNil ? 0 : aNil ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "ar", { numeric: true });
}

/** الصفوف الظاهرة: الفلاتر، ثم البحث، ثم الترتيب (الفارغ آخراً في الاتجاهين) */
export function applyTableState<Row>(rows: readonly Row[], state: TableState, logic: TableLogic<Row>): Row[] {
  const q = state.q.trim() ? (logic.normalize ?? ((t: string) => t.trim().toLowerCase()))(state.q) : "";
  const out = rows.filter((row) => passes(row, state, logic, null, q));
  const sort = state.sort;
  const column = sort ? logic.columns?.find((c) => c.key === sort.key && c.sortValue) : undefined;
  if (!sort || !column?.sortValue) return out;
  const value = column.sortValue;
  const dir = sort.dir === "desc" ? -1 : 1;
  return out
    .map((row, index) => ({ row, index, v: value(row) }))
    .sort((a, b) => {
      const aNil = a.v === null || a.v === undefined || a.v === "";
      const bNil = b.v === null || b.v === undefined || b.v === "";
      if (aNil !== bNil) return aNil ? 1 : -1;
      return dir * compareValues(a.v, b.v) || a.index - b.index;
    })
    .map((x) => x.row);
}

/** عدد كل شريحة مع فلاتر المجموعات الأخرى والبحث، فيرى الموظف ما يبقى لو اختارها */
export function chipCounts<Row>(rows: readonly Row[], state: TableState, logic: TableLogic<Row>): Record<string, Record<string, number>> {
  const q = state.q.trim() ? (logic.normalize ?? ((t: string) => t.trim().toLowerCase()))(state.q) : "";
  const counts: Record<string, Record<string, number>> = {};
  for (const group of logic.groups ?? []) {
    const base = rows.filter((row) => passes(row, state, logic, group.key, q));
    const groupCounts: Record<string, number> = { "": base.length };
    for (const chip of group.chips) groupCounts[chip.key] = base.filter(chip.test).length;
    counts[group.key] = groupCounts;
  }
  return counts;
}

export function isFiltered(state: TableState): boolean {
  return Object.keys(state.filters).length > 0 || state.q.trim() !== "";
}

/** يختار شريحة أو يرجع المجموعة لـ «الكل» (null) */
export function withFilter(state: TableState, group: string, chip: string | null): TableState {
  const filters: Record<string, string> = { ...state.filters };
  if (chip) filters[group] = chip;
  else delete filters[group];
  return { ...state, filters };
}

/** الضغط على ترويسة: تصاعدي ثم تنازلي ثم بلا ترتيب */
export function nextSort(current: TableSort | null, key: string): TableSort | null {
  if (!current || current.key !== key) return { key, dir: "asc" };
  return current.dir === "asc" ? { key, dir: "desc" } : null;
}

/** نفس العرض؟ (لتعليم العرض المحفوظ المطابق للحالة الحالية) */
export function sameState(a: TableState, b: TableState): boolean {
  const ak = Object.keys(a.filters).sort();
  const bk = Object.keys(b.filters).sort();
  if (ak.length !== bk.length || ak.some((k, i) => k !== bk[i] || a.filters[k] !== b.filters[k])) return false;
  if (a.q.trim() !== b.q.trim()) return false;
  if (!a.sort || !b.sort) return a.sort === b.sort;
  return a.sort.key === b.sort.key && a.sort.dir === b.sort.dir;
}

/** حالة من قيمة محفوظة غير موثوقة (localStorage): ما لا يطابق الشكل يُهمل */
export function coerceTableState(value: unknown): TableState {
  if (!value || typeof value !== "object") return EMPTY_TABLE_STATE;
  const v = value as Record<string, unknown>;
  const filters: Record<string, string> = {};
  if (v.filters && typeof v.filters === "object") {
    for (const [k, chip] of Object.entries(v.filters as Record<string, unknown>)) if (typeof chip === "string" && chip) filters[k] = chip;
  }
  const q = typeof v.q === "string" ? v.q.slice(0, 120) : "";
  let sort: TableSort | null = null;
  if (v.sort && typeof v.sort === "object") {
    const s = v.sort as Record<string, unknown>;
    if (typeof s.key === "string" && (s.dir === "asc" || s.dir === "desc")) sort = { key: s.key, dir: s.dir };
  }
  return { filters, q, sort };
}
