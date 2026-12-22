/**
 * عرض قيم الكتالوج وفروق النسخ (دوال صافية، تعمل في الخادم والعميل). القيم الفارغة «—»، والمنطقي نعم/لا،
 * والمصفوفة بفواصل، وحقل الاختيار باسم خياره لا بمفتاحه. الأرقام لاتينية.
 */
import type { FieldDef, Option, OptionSource, ResourceDef } from "@/lib/validation/admin/catalog";

export type OptionsBySource = Partial<Record<OptionSource, readonly Option[]>>;

export const EMPTY_VALUE = "—";

export function optionsOf(field: FieldDef, sources: OptionsBySource): readonly Option[] {
  if (field.options) return field.options;
  return field.source ? (sources[field.source] ?? []) : [];
}

export function displayValue(field: FieldDef, value: unknown, sources: OptionsBySource): string {
  if (value === null || value === undefined || value === "") return EMPTY_VALUE;
  if (field.kind === "bool") return value === true ? "نعم" : "لا";
  if (field.kind === "tags") return Array.isArray(value) && value.length > 0 ? value.join("، ") : EMPTY_VALUE;
  if (field.kind === "select") {
    const label = optionsOf(field, sources).find((o) => o.value === value)?.label;
    return label ?? String(value);
  }
  return String(value);
}

export interface FieldChange {
  field: FieldDef;
  before: string;
  after: string;
}

/** الحقول التي تغيرت بين نسختين (حقول المورد فقط، بلا updated_at) */
export function changedFields(
  resource: ResourceDef,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  sources: OptionsBySource,
): FieldChange[] {
  const out: FieldChange[] = [];
  for (const field of resource.fields) {
    const b = before?.[field.key];
    const a = after?.[field.key];
    if (JSON.stringify(b ?? null) === JSON.stringify(a ?? null)) continue;
    out.push({ field, before: displayValue(field, b, sources), after: displayValue(field, a, sources) });
  }
  return out;
}

export type VersionKind = "insert" | "update" | "delete";

export function versionKind(before: unknown, after: unknown): VersionKind {
  return before == null ? "insert" : after == null ? "delete" : "update";
}

export const VERSION_KIND_TEXT: Record<VersionKind, string> = {
  insert: "إضافة",
  update: "تعديل",
  delete: "حذف",
};

/** ما يفعله «استرجع هذه النسخة» بحسب نوع التعديل */
export const RESTORE_EFFECT: Record<VersionKind, string> = {
  insert: "يُحذف الصف الذي أُضيف في هذا التعديل",
  update: "يرجع الصف إلى حاله قبل هذا التعديل",
  delete: "يرجع الصف المحذوف كما كان",
};

/** اسم الصف من نسخته (العنوان، وإلا المفتاح) */
export function rowTitle(resource: ResourceDef, row: Record<string, unknown> | null, fallback: string): string {
  const v = row?.[resource.title];
  return typeof v === "string" && v.trim() ? v : fallback;
}
