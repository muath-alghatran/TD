import "server-only";
import type { DashLightRow } from "@/data/dash-lights";
import { DASH_LIGHT_COLORS } from "@/data/dash-lights";
import type { ServiceSpecialty } from "@/data/services";
import { SYMPTOM_GROUPS, SYMPTOM_URGENCY_LINES, type SymptomRow } from "@/data/symptoms";
import { bookingHref } from "@/lib/booking-link";
import { readTable } from "@/lib/db/content";
import { eq } from "@/lib/db/exec/types";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { DashLightColor, DashLightRow, DashLightSymbol } from "@/data/dash-lights";
export type { SymptomRow, SymptomUrgency } from "@/data/symptoms";
export { DASH_LIGHT_COLORS, SYMPTOM_URGENCY_LINES };

const SYMPTOM_COLUMNS = ["id", "text", "specialty", "service_slug", "urgency", "note", "sort"] as const satisfies readonly (keyof SymptomRow)[];

/** أعراض «وش تحس في سيارتك؟» بترتيبها */
export const listSymptoms = defineReader("listSymptoms", TAGS.content, async (): Promise<SymptomRow[]> =>
  (await readTable("symptoms", { columns: SYMPTOM_COLUMNS, order: [{ column: "sort" }, { column: "id" }] })) as unknown as SymptomRow[],
);

export const getSymptom = defineReader("getSymptom", TAGS.content, async (id: string): Promise<SymptomRow | null> => {
  const [row] = await readTable("symptoms", { columns: SYMPTOM_COLUMNS, filters: [eq("id", id)], limit: 1 });
  return (row as unknown as SymptomRow | undefined) ?? null;
});

/** لمبات الطبلون بترتيبها */
export const listDashLights = defineReader("listDashLights", TAGS.content, async (): Promise<DashLightRow[]> =>
  (await readTable("dash_lights", {
    columns: ["id", "name", "color", "meaning", "action", "service_slug", "sort"],
    order: [{ column: "sort" }, { column: "id" }],
  })) as unknown as DashLightRow[],
);

export interface SymptomGroup {
  key: ServiceSpecialty;
  name: string;
  symptoms: SymptomRow[];
}

/** الأعراض مجموعتين: الميزان وعضلات السيارة، ثم الكهرباء */
export function groupSymptoms(symptoms: readonly SymptomRow[]): SymptomGroup[] {
  return [...SYMPTOM_GROUPS]
    .sort((a, b) => a.sort - b.sort)
    .map((g) => ({ key: g.key, name: g.name, symptoms: symptoms.filter((s) => s.specialty === g.key) }))
    .filter((g) => g.symptoms.length > 0);
}

/** رابط حجز الخدمة المقترحة والعرَض مكتوب في الملاحظات */
export function symptomBookingHref(symptom: Pick<SymptomRow, "service_slug" | "text">): string {
  return bookingHref(symptom.service_slug, symptom.text);
}

/** ملاحظة الحجز من لمبة طبلون: «لمبة <الاسم> ولّعت» */
export function dashLightNote(light: Pick<DashLightRow, "name">): string {
  return `لمبة ${light.name} ولّعت`;
}

/**
 * رابط إجراء اللمبة: الحمراء (بلا خدمة) تروح لطلب السطحة، والصفراء لحجز خدمتها واللمبة مكتوبة
 * في الملاحظات — بنفس شكل رابط العرَض.
 */
export function dashLightHref(light: Pick<DashLightRow, "name" | "color" | "service_slug">): string {
  if (light.color === "red" || light.service_slug === null) return "/tow";
  return symptomBookingHref({ service_slug: light.service_slug, text: dashLightNote(light) });
}
