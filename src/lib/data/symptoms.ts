import { DASH_LIGHTS, DASH_LIGHT_COLORS, type DashLightRow } from "@/data/dash-lights";
import { SYMPTOMS, SYMPTOM_GROUPS, SYMPTOM_URGENCY_LINES, type SymptomRow } from "@/data/symptoms";
import type { ServiceSpecialty } from "@/data/services";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { DashLightColor, DashLightRow, DashLightSymbol } from "@/data/dash-lights";
export type { SymptomRow, SymptomUrgency } from "@/data/symptoms";
export { DASH_LIGHT_COLORS, SYMPTOM_URGENCY_LINES };

/** أعراض «وش تحس في سيارتك؟» بترتيبها */
export const listSymptoms = defineReader("listSymptoms", TAGS.content, (): SymptomRow[] => [...SYMPTOMS].sort((a, b) => a.sort - b.sort));

export const getSymptom = defineReader("getSymptom", TAGS.content, (id: string): SymptomRow | null => SYMPTOMS.find((s) => s.id === id) ?? null);

/** لمبات الطبلون بترتيبها */
export const listDashLights = defineReader("listDashLights", TAGS.content, (): DashLightRow[] => [...DASH_LIGHTS].sort((a, b) => a.sort - b.sort));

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
  return `/booking?service=${encodeURIComponent(symptom.service_slug)}&note=${encodeURIComponent(symptom.text)}`;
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
