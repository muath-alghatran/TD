import { formatRiyal } from "@/lib/xlsx/money";
import { AVAILABLE_LABEL, UNAVAILABLE_LABEL, type DiffField } from "@/lib/xlsx/prices";

/** عنوان الحقل في المعاينة */
export const FIELD_LABEL: Readonly<Record<DiffField, string>> = { price: "السعر", warranty_months: "الضمان", available: "التوفر" };

/** قيمة حقل للعرض: السعر بالريال والضمان بالأشهر والتوفر نصاً، والفارغ «—» */
export function diffValueText(field: DiffField, value: number | boolean | null): string {
  if (value === null) return "—";
  if (field === "price") return `${formatRiyal(Number(value))} ر.س`;
  if (field === "warranty_months") return `${value} شهر`;
  return value ? AVAILABLE_LABEL : UNAVAILABLE_LABEL;
}

/** ملف ‎.xlsx‎ من base64 كما يرجع من الخادم */
export function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
