import { describe, expect, it } from "vitest";
import { addView, cleanViewName, MAX_VIEWS, parseViews, readViews, removeView, viewsKey, writeViews, type ViewStorage } from "./saved-views";
import {
  applyTableState,
  chipCounts,
  coerceTableState,
  EMPTY_TABLE_STATE,
  isFiltered,
  nextSort,
  sameState,
  withFilter,
  type TableLogic,
  type TableState,
} from "./table-state";

interface Row {
  id: string;
  kind: "parts" | "booking";
  stage: "new" | "paid";
  name: string;
  total: number | null;
}

const ROWS: Row[] = [
  { id: "1", kind: "parts", stage: "new", name: "دينمو", total: 300 },
  { id: "2", kind: "booking", stage: "paid", name: "ميزان", total: null },
  { id: "3", kind: "parts", stage: "paid", name: "سلف", total: 120 },
  { id: "4", kind: "booking", stage: "new", name: "كهرباء", total: 80 },
];

const LOGIC: TableLogic<Row> = {
  groups: [
    {
      key: "kind",
      label: "النوع",
      chips: [
        { key: "parts", label: "قطع", test: (r) => r.kind === "parts" },
        { key: "booking", label: "حجز", test: (r) => r.kind === "booking" },
      ],
    },
    {
      key: "stage",
      label: "المرحلة",
      chips: [
        { key: "new", label: "جديد", test: (r) => r.stage === "new" },
        { key: "paid", label: "مدفوع", test: (r) => r.stage === "paid" },
      ],
    },
  ],
  match: (r, q) => r.name.includes(q),
  columns: [{ key: "total", sortValue: (r) => r.total }, { key: "name", sortValue: (r) => r.name }],
};

const ids = (rows: Row[]) => rows.map((r) => r.id);

describe("فلاتر الشرائح والبحث والترتيب", () => {
  it("بلا فلاتر كل الصفوف بترتيبها", () => {
    expect(ids(applyTableState(ROWS, EMPTY_TABLE_STATE, LOGIC))).toEqual(["1", "2", "3", "4"]);
    expect(isFiltered(EMPTY_TABLE_STATE)).toBe(false);
  });

  it("المجموعات تتقاطع، و«الكل» يلغي المجموعة", () => {
    let state = withFilter(EMPTY_TABLE_STATE, "kind", "parts");
    expect(ids(applyTableState(ROWS, state, LOGIC))).toEqual(["1", "3"]);
    state = withFilter(state, "stage", "paid");
    expect(ids(applyTableState(ROWS, state, LOGIC))).toEqual(["3"]);
    state = withFilter(state, "kind", null);
    expect(ids(applyTableState(ROWS, state, LOGIC))).toEqual(["2", "3"]);
    expect(isFiltered(state)).toBe(true);
  });

  it("شريحة غير معروفة (عرض قديم) لا تخفي شيئاً", () => {
    expect(ids(applyTableState(ROWS, withFilter(EMPTY_TABLE_STATE, "kind", "keys"), LOGIC))).toHaveLength(4);
  });

  it("البحث داخل الجدول بالنص المطبَّع", () => {
    expect(ids(applyTableState(ROWS, { ...EMPTY_TABLE_STATE, q: " ميزان " }, LOGIC))).toEqual(["2"]);
  });

  it("الترتيب تصاعدي وتنازلي والفارغ آخراً، ثم بلا ترتيب", () => {
    const asc = { ...EMPTY_TABLE_STATE, sort: { key: "total", dir: "asc" as const } };
    expect(ids(applyTableState(ROWS, asc, LOGIC))).toEqual(["4", "3", "1", "2"]);
    const desc = { ...EMPTY_TABLE_STATE, sort: { key: "total", dir: "desc" as const } };
    expect(ids(applyTableState(ROWS, desc, LOGIC))).toEqual(["1", "3", "4", "2"]);
    expect(nextSort(null, "total")).toEqual({ key: "total", dir: "asc" });
    expect(nextSort({ key: "total", dir: "asc" }, "total")).toEqual({ key: "total", dir: "desc" });
    expect(nextSort({ key: "total", dir: "desc" }, "total")).toBeNull();
    expect(nextSort({ key: "total", dir: "desc" }, "name")).toEqual({ key: "name", dir: "asc" });
  });

  it("عدد كل شريحة مع فلاتر المجموعات الأخرى", () => {
    const counts = chipCounts(ROWS, withFilter(EMPTY_TABLE_STATE, "stage", "new"), LOGIC);
    expect(counts.kind).toEqual({ "": 2, parts: 1, booking: 1 });
    expect(counts.stage).toEqual({ "": 4, new: 2, paid: 2 });
  });
});

describe("العروض المحفوظة على الجهاز", () => {
  function memoryStorage(): ViewStorage & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  }
  const NEW_PARTS: TableState = { filters: { kind: "parts", stage: "new" }, q: "", sort: null };

  it("حفظ وقراءة وحذف بمفتاح لكل جدول", () => {
    const storage = memoryStorage();
    let views = addView([], { id: "v1", name: "  قطع   جديدة ", state: NEW_PARTS, now: "2026-12-16T10:00:00Z" });
    expect(views[0].name).toBe("قطع جديدة");
    expect(writeViews(storage, "orders", views)).toBe(true);
    expect(storage.data.has(viewsKey("orders"))).toBe(true);
    expect(readViews<TableState>(storage, "orders")).toEqual(views);
    expect(readViews(storage, "customers")).toEqual([]);
    views = removeView(views, "v1");
    expect(views).toEqual([]);
  });

  it("الاسم نفسه يستبدل، والفارغ لا يُحفظ، والحد الأعلى", () => {
    let views = addView([], { id: "a", name: "أ", state: NEW_PARTS, now: "t" });
    views = addView(views, { id: "b", name: "أ", state: EMPTY_TABLE_STATE, now: "t" });
    expect(views.map((v) => v.id)).toEqual(["b"]);
    expect(addView(views, { id: "c", name: "   ", state: NEW_PARTS, now: "t" })).toHaveLength(1);
    for (let i = 0; i < 20; i++) views = addView(views, { id: `x${i}`, name: `عرض ${i}`, state: NEW_PARTS, now: "t" });
    expect(views).toHaveLength(MAX_VIEWS);
    expect(cleanViewName("ا".repeat(60))).toHaveLength(40);
  });

  it("التالف والتخزين المعطل لا يكسران الجدول", () => {
    expect(parseViews("{not json")).toEqual([]);
    expect(parseViews(JSON.stringify([{ id: 1 }, { id: "ok", name: "ن", created_at: "t", state: {} }]))).toHaveLength(1);
    const broken: ViewStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readViews(broken, "orders")).toEqual([]);
    expect(writeViews(broken, "orders", [])).toBe(false);
    expect(readViews(null, "orders")).toEqual([]);
  });

  it("الحالة من قيمة محفوظة غير موثوقة، ومقارنة العروض", () => {
    expect(coerceTableState({ filters: { kind: "parts", bad: 3 }, q: 5, sort: { key: "total", dir: "up" } })).toEqual({
      filters: { kind: "parts" },
      q: "",
      sort: null,
    });
    expect(coerceTableState(null)).toEqual(EMPTY_TABLE_STATE);
    expect(sameState(NEW_PARTS, { filters: { stage: "new", kind: "parts" }, q: " ", sort: null })).toBe(true);
    expect(sameState(NEW_PARTS, { ...NEW_PARTS, sort: { key: "total", dir: "asc" } })).toBe(false);
  });
});
