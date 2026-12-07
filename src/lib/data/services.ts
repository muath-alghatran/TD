import { PRICE_AFTER_CONFIRM, SERVICES, SERVICE_SPECIALTIES, type ServiceRow, type ServiceSpecialty } from "@/data/services";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { ServiceIcon, ServiceRow, ServiceSpecialty } from "@/data/services";
export { PRICE_AFTER_CONFIRM };

/** خدمات الحجز المنشورة بترتيبها: الميزان ثم الكهرباء */
export const listServices = defineReader("listServices", TAGS.services, (): ServiceRow[] =>
  SERVICES.filter((s) => s.published).sort((a, b) => a.sort - b.sort),
);

export const getService = defineReader("getService", TAGS.services, (slug: string): ServiceRow | null =>
  SERVICES.find((s) => s.slug === slug && s.published) ?? null,
);

export interface ServiceGroup {
  key: ServiceSpecialty;
  name: string;
  services: ServiceRow[];
}

/** الخدمات مجموعتين بعنوانيهما للحجز: الميزان، ثم الكهرباء — والمجموعة الفارغة لا تظهر */
export function groupServices(services: readonly ServiceRow[]): ServiceGroup[] {
  return [...SERVICE_SPECIALTIES]
    .sort((a, b) => a.sort - b.sort)
    .map((g) => ({ key: g.key, name: g.name, services: services.filter((s) => s.specialty === g.key) }))
    .filter((g) => g.services.length > 0);
}
