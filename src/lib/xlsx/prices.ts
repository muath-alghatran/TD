/**
 * ورقة الأسعار (برومت v3.0 §5.4 «Excel»): الأعمدة والتصدير والتحقق ومعاينة الفروقات. دوال صافية بلا قاعدة:
 * الكتالوج والصفوف الحالية تُمرَّر، فيُختبر كل شيء بلا خادم. الاعتماد يمر بدالة القاعدة apply_price_batch
 * التي تتحقق بنفسها مرة ثانية وتطبّق الدفعة كلها أو لا شيء.
 */
import { parseRiyalToHalalas, halalasToRiyal, latinDigits } from "./money";
import type { XlsxCell } from "./types";

export type PriceItemType = "part" | "labor" | "key_set" | "tasfiya" | "tow";

export const ITEM_TYPE_LABEL: Readonly<Record<PriceItemType, string>> = {
  part: "قطعة",
  labor: "شغل يد",
  key_set: "طقم مفاتيح",
  tasfiya: "تصفية",
  tow: "سطحة",
};

export const PRICE_HEADERS = ["نوع البند", "المرجع", "الاسم", "الجودة", "الجيل", "السعر (ريال)", "الضمان (أشهر)", "التوفر"] as const;
export const PRICE_SHEET_NAME = "الأسعار";
export const PRICE_COLUMN_WIDTHS = [14, 34, 36, 14, 34, 16, 16, 14] as const;
export const AVAILABLE_LABEL = "متوفر";
export const UNAVAILABLE_LABEL = "غير متوفر";

/** أكبر عدد صفوف في دفعة (نفس حد apply_price_batch) */
export const MAX_PRICE_ROWS = 20000;

/** الأنواع التي لها جودة */
export function typeHasGrade(type: PriceItemType): boolean {
  return type === "part" || type === "tasfiya";
}

/* ───────────── التصدير ───────────── */

/** صف أسعار كما في القاعدة (هللة) مع اسم البند */
export interface PriceSheetRow {
  item_type: PriceItemType;
  item_ref: string;
  name: string;
  grade: string | null;
  generation_id: string | null;
  /** اسم الجيل للعرض في عمود الاسم */
  generation_name?: string | null;
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
}

export interface GradeInfo {
  key: string;
  name: string;
}

export function availableText(value: boolean | null): string {
  return value === null ? "" : value ? AVAILABLE_LABEL : UNAVAILABLE_LABEL;
}

/** الصفوف → خانات الورقة بترويستها. الجودة باسمها العربي والجيل بمعرّفه (يُقرأ عند الاستيراد) */
export function priceSheetCells(rows: readonly PriceSheetRow[], grades: readonly GradeInfo[]): XlsxCell[][] {
  const gradeName = new Map(grades.map((g) => [g.key, g.name]));
  return [
    [...PRICE_HEADERS],
    ...rows.map((r): XlsxCell[] => [
      ITEM_TYPE_LABEL[r.item_type],
      r.item_ref,
      r.generation_name ? `${r.name} — ${r.generation_name}` : r.name,
      r.grade ? (gradeName.get(r.grade) ?? r.grade) : "",
      r.generation_id ?? "",
      r.price === null ? null : halalasToRiyal(r.price),
      r.warranty_months,
      availableText(r.available),
    ]),
  ];
}

/* ───────────── الكتالوج والحالي (مدخلات التحقق) ───────────── */

export interface PriceCatalog {
  grades: readonly GradeInfo[];
  /** `${type}|${ref}` لكل بند صالح للتسعير */
  items: ReadonlySet<string>;
  generations: ReadonlySet<string>;
  /** اسم البند للمعاينة: `${type}|${ref}` ← الاسم */
  names?: ReadonlyMap<string, string>;
}

export interface CurrentPrice {
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
}

export function itemKey(type: string, ref: string): string {
  return `${type}|${ref}`;
}

export function priceRowKey(type: string, ref: string, grade: string | null, generation: string | null): string {
  return `${type}|${ref}|${grade ?? ""}|${generation ?? ""}`;
}

/* ───────────── التحقق ───────────── */

export interface RowIssue {
  /** رقم الصف في Excel (يبدأ من 1، والترويسة 1) */
  row: number;
  /** العمود الذي فيه الخطأ */
  column: (typeof PRICE_HEADERS)[number] | null;
  message: string;
}

export interface ParsedPriceRow {
  row: number;
  item_type: PriceItemType;
  item_ref: string;
  grade: string | null;
  generation_id: string | null;
  price: number | null;
  warranty_months: number | null;
  available: boolean | null;
}

export type DiffField = "price" | "warranty_months" | "available";

export interface DiffChange {
  field: DiffField;
  old: number | boolean | null;
  new: number | boolean | null;
}

export interface DiffRow {
  row: number;
  item_type: PriceItemType;
  item_ref: string;
  name: string;
  grade: string | null;
  grade_name: string | null;
  generation_id: string | null;
  /** صف جديد لم يكن له سعر مسجّل */
  created: boolean;
  changes: DiffChange[];
}

export interface PriceSheetResult {
  /** أخطاء الملف كله (ترويسة ناقصة، ملف فارغ، أكثر من الحد) */
  fileErrors: string[];
  errors: RowIssue[];
  /** الصفوف المقروءة الصالحة (مع غير المتغيرة) */
  parsed: ParsedPriceRow[];
  /** الصفوف التي فيها تغيير فقط */
  diff: DiffRow[];
  counts: { rows: number; valid: number; changed: number; unchanged: number; created: number; errors: number; cleared: number };
}

const TYPE_ALIASES: Readonly<Record<string, PriceItemType>> = (() => {
  const map: Record<string, PriceItemType> = {};
  for (const [type, label] of Object.entries(ITEM_TYPE_LABEL) as [PriceItemType, string][]) {
    map[type] = type;
    map[label] = type;
  }
  map["مفاتيح"] = "key_set";
  map["شغل اليد"] = "labor";
  map["قطع"] = "part";
  map["سطحه"] = "tow";
  return map;
})();

function norm(text: string): string {
  return latinDigits(text).replace(/[\u200f\u200e\u00a0]/g, " ").replace(/\s+/g, " ").trim();
}

function textOf(cell: XlsxCell | undefined): string {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "number") return String(cell);
  if (typeof cell === "boolean") return cell ? "1" : "0";
  return norm(cell);
}

const HEADER_ALIASES: Readonly<Record<(typeof PRICE_HEADERS)[number], readonly string[]>> = {
  "نوع البند": ["نوع البند", "النوع", "item_type", "type"],
  المرجع: ["المرجع", "المفتاح", "item_ref", "ref"],
  الاسم: ["الاسم", "name"],
  الجودة: ["الجودة", "grade"],
  الجيل: ["الجيل", "generation", "generation_id"],
  "السعر (ريال)": ["السعر (ريال)", "السعر", "السعر بالريال", "price"],
  "الضمان (أشهر)": ["الضمان (أشهر)", "الضمان", "الضمان بالأشهر", "warranty_months", "warranty"],
  التوفر: ["التوفر", "available", "availability"],
};

function headerIndexes(header: readonly XlsxCell[]): Map<(typeof PRICE_HEADERS)[number], number> {
  const found = new Map<(typeof PRICE_HEADERS)[number], number>();
  header.forEach((cell, index) => {
    const text = textOf(cell).toLowerCase();
    if (!text) return;
    for (const key of PRICE_HEADERS) {
      if (!found.has(key) && HEADER_ALIASES[key].some((a) => a.toLowerCase() === text)) found.set(key, index);
    }
  });
  return found;
}

function parseAvailable(text: string): boolean | null | "invalid" {
  const t = text.toLowerCase();
  if (t === "") return null;
  if (["متوفر", "نعم", "yes", "true", "1", "y"].includes(t)) return true;
  if (["غير متوفر", "لا", "no", "false", "0", "n", "ما يتوفر", "منتهي"].includes(t)) return false;
  return "invalid";
}

function sameValue(a: number | boolean | null, b: number | boolean | null): boolean {
  return a === b;
}

/**
 * الورقة (الصف الأول ترويسة) ← صفوف صالحة وأخطاء وفروقات عن الحالي.
 * - الصف الفارغ كله يُتجاوز. الخانة الفارغة في السعر والضمان والتوفر تعني «بلا قيمة» (تمسح القديمة).
 * - الأخطاء: نوع أو مفتاح مجهول، جودة ناقصة أو لا تصح للنوع أو غير موجودة، جيل غير موجود، سعر سالب أو غير
 *   رقمي أو بأكثر من منزلتين، ضمان ليس عدداً صحيحاً بين 0 و120، توفر غير مفهوم، وصف مكرر.
 */
export function parsePriceSheet(rows: readonly (readonly XlsxCell[])[], catalog: PriceCatalog, current: ReadonlyMap<string, CurrentPrice>): PriceSheetResult {
  const empty = (fileErrors: string[]): PriceSheetResult => ({
    fileErrors,
    errors: [],
    parsed: [],
    diff: [],
    counts: { rows: 0, valid: 0, changed: 0, unchanged: 0, created: 0, errors: 0, cleared: 0 },
  });
  const headerRow = rows[0] ?? [];
  const cols = headerIndexes(headerRow);
  const missing = (["نوع البند", "المرجع", "السعر (ريال)"] as const).filter((h) => !cols.has(h));
  if (missing.length > 0) return empty([`الترويسة ناقصة: ${missing.map((m) => `«${m}»`).join("، ")}. صدّر الملف من هنا وعدّل عليه بدل ملف جديد.`]);
  const body = rows.slice(1);
  if (body.length > MAX_PRICE_ROWS) return empty([`الملف فيه صفوف أكثر من ${MAX_PRICE_ROWS}.`]);

  const gradeByName = new Map<string, string>();
  for (const g of catalog.grades) {
    gradeByName.set(norm(g.key).toLowerCase(), g.key);
    gradeByName.set(norm(g.name).toLowerCase(), g.key);
  }
  const names = catalog.names ?? new Map<string, string>();

  const errors: RowIssue[] = [];
  const parsed: ParsedPriceRow[] = [];
  const diff: DiffRow[] = [];
  const seen = new Map<string, number>();
  let counted = 0;
  let unchanged = 0;
  let created = 0;
  let cleared = 0;

  const cell = (row: readonly XlsxCell[], key: (typeof PRICE_HEADERS)[number]): XlsxCell | undefined => {
    const i = cols.get(key);
    return i === undefined ? undefined : row[i];
  };

  body.forEach((row, i) => {
    const rowNo = i + 2;
    const relevant = PRICE_HEADERS.filter((h) => h !== "الاسم").some((h) => textOf(cell(row, h)) !== "");
    if (!relevant) return;
    counted += 1;
    const issues: RowIssue[] = [];
    const fail = (column: RowIssue["column"], message: string) => issues.push({ row: rowNo, column, message });

    const typeText = textOf(cell(row, "نوع البند"));
    const type = TYPE_ALIASES[typeText] ?? TYPE_ALIASES[typeText.toLowerCase()];
    if (!type) fail("نوع البند", typeText ? `نوع البند «${typeText}» غير معروف` : "نوع البند فارغ");

    const ref = textOf(cell(row, "المرجع"));
    if (!ref) fail("المرجع", "المرجع فارغ");
    else if (type && !catalog.items.has(itemKey(type, ref))) fail("المرجع", `المفتاح «${ref}» غير موجود في ${ITEM_TYPE_LABEL[type]}`);

    const gradeText = textOf(cell(row, "الجودة"));
    let grade: string | null = null;
    if (type) {
      if (typeHasGrade(type)) {
        if (!gradeText) fail("الجودة", "الجودة مطلوبة لهذا النوع");
        else {
          grade = gradeByName.get(gradeText.toLowerCase()) ?? null;
          if (!grade) fail("الجودة", `الجودة «${gradeText}» غير موجودة`);
        }
      } else if (gradeText) fail("الجودة", `${ITEM_TYPE_LABEL[type]} ما له جودة: اترك الخانة فارغة`);
    }

    const generationText = textOf(cell(row, "الجيل"));
    const generation = generationText || null;
    if (generation && !catalog.generations.has(generation)) fail("الجيل", `الجيل «${generation}» غير موجود`);

    let price: number | null = null;
    const rawPrice = cell(row, "السعر (ريال)");
    if (rawPrice !== null && rawPrice !== undefined && textOf(rawPrice) !== "") {
      const parsedPrice = typeof rawPrice === "boolean" ? ({ ok: false, reason: "not_number" } as const) : parseRiyalToHalalas(rawPrice);
      if (parsedPrice.ok) price = parsedPrice.halalas;
      else {
        const reasons = {
          not_number: "السعر لازم يكون رقماً",
          negative: "السعر ما يصير سالباً",
          too_many_decimals: "السعر بأكثر من منزلتين عشريتين",
          too_large: "السعر أكبر من المسموح",
        } as const;
        fail("السعر (ريال)", `${reasons[parsedPrice.reason]} (${textOf(rawPrice)})`);
      }
    }

    let warranty: number | null = null;
    const warrantyText = textOf(cell(row, "الضمان (أشهر)"));
    if (warrantyText) {
      const n = Number(warrantyText);
      if (!Number.isInteger(n) || n < 0 || n > 120) fail("الضمان (أشهر)", `الضمان لازم يكون عدداً صحيحاً من 0 إلى 120 (${warrantyText})`);
      else warranty = n;
    }

    const availableParsed = parseAvailable(textOf(cell(row, "التوفر")));
    let available: boolean | null = null;
    if (availableParsed === "invalid") fail("التوفر", `التوفر «${textOf(cell(row, "التوفر"))}» غير مفهوم: «${AVAILABLE_LABEL}» أو «${UNAVAILABLE_LABEL}» أو فارغ`);
    else available = availableParsed;

    if (issues.length === 0 && type) {
      const key = priceRowKey(type, ref, grade, generation);
      const first = seen.get(key);
      if (first !== undefined) fail(null, `الصف مكرر (نفس البند في الصف ${first})`);
      else seen.set(key, rowNo);
    }
    if (issues.length > 0 || !type) {
      errors.push(...issues);
      return;
    }

    const old = current.get(priceRowKey(type, ref, grade, generation));
    // عمود غير موجود في الملف أصلاً = لا تغيير لحقله (غير الفارغ، الذي يعني مسح القيمة)
    if (!cols.has("الضمان (أشهر)")) warranty = old?.warranty_months ?? null;
    if (!cols.has("التوفر")) available = old?.available ?? null;
    const next: ParsedPriceRow = { row: rowNo, item_type: type, item_ref: ref, grade, generation_id: generation, price, warranty_months: warranty, available };
    parsed.push(next);
    const changes: DiffChange[] = [];
    for (const field of ["price", "warranty_months", "available"] as const) {
      const before = old ? old[field] : null;
      if (!sameValue(before, next[field])) changes.push({ field, old: before, new: next[field] });
    }
    if (changes.length === 0) {
      unchanged += 1;
      return;
    }
    const wasCreated = !old || (old.price === null && old.warranty_months === null && old.available === null);
    if (wasCreated) created += 1;
    if (changes.some((c) => c.new === null && c.old !== null)) cleared += 1;
    diff.push({
      row: rowNo,
      item_type: type,
      item_ref: ref,
      name: names.get(itemKey(type, ref)) ?? ref,
      grade,
      grade_name: grade ? (catalog.grades.find((g) => g.key === grade)?.name ?? grade) : null,
      generation_id: generation,
      created: wasCreated,
      changes,
    });
  });

  const fileErrors = counted === 0 ? ["الملف ما فيه صفوف أسعار."] : [];
  return {
    fileErrors,
    errors,
    parsed,
    diff,
    counts: { rows: counted, valid: parsed.length, changed: diff.length, unchanged, created, errors: new Set(errors.map((e) => e.row)).size, cleared },
  };
}

/** صفوف الدفعة لـapply_price_batch: الحقول المتغيرة فقط، والريال هللة */
export function batchRows(diff: readonly DiffRow[]): Record<string, unknown>[] {
  return diff.map((d) => {
    const row: Record<string, unknown> = { item_type: d.item_type, item_ref: d.item_ref, grade: d.grade, generation_id: d.generation_id };
    for (const c of d.changes) row[c.field] = c.new;
    return row;
  });
}
