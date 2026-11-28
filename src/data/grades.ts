/**
 * جدول grades — الجودتان المعتمدتان في كل مكان: وكالة، ودرجة أولى.
 * مدد الضمان لا تُكتب هنا: هي في src/data/warranty-rules.ts حسب فئة القطعة والجودة.
 */

export type GradeKey = "agency" | "first";

export interface GradeRow {
  key: GradeKey;
  name: string;
  sort: number;
}

export const GRADES: readonly GradeRow[] = [
  { key: "agency", name: "وكالة", sort: 1 },
  { key: "first", name: "درجة أولى", sort: 2 },
];
