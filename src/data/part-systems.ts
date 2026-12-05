/**
 * جدول part_systems — الأنظمة الأربعة في متجر القطع ومخطط السيارة (برومت v2.0، القسم 4).
 * مفاتيحها هي نفسها مفاتيح طبقات المخطط في src/lib/diagram-zones.ts.
 */

export type PartSystemKey = "electrical" | "ac" | "chassis" | "mechanics";

export type PartSystemIcon = "zap" | "snowflake" | "spring" | "cog";

export interface PartSystemRow {
  key: PartSystemKey;
  name: string;
  /** سطر قصير تحت الاسم في البلاطة */
  hint: string;
  icon: PartSystemIcon;
  sort: number;
}

export const PART_SYSTEMS: readonly PartSystemRow[] = [
  { key: "electrical", name: "الكهرباء", hint: "البطارية والدينمو والأنوار والحساسات", icon: "zap", sort: 1 },
  { key: "ac", name: "التكييف", hint: "الكمبروسر والمراوح وفلتر المكيف", icon: "snowflake", sort: 2 },
  { key: "chassis", name: "الميزان وعضلات السيارة", hint: "المقصات والمساعدات والدركسون", icon: "spring", sort: 3 },
  { key: "mechanics", name: "الميكانيكا العامة", hint: "التبريد والفرامل والسيور والوقود", icon: "cog", sort: 4 },
];
