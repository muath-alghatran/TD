/**
 * خدمات الحجز: الأنواع والثوابت والدوال الصافية (آمنة لمكوّنات العميل). القراءة في services.server.ts.
 */
import { PRICE_AFTER_CONFIRM, SERVICE_SPECIALTIES, type ServiceRow, type ServiceSpecialty } from "@/data/services";

export type { ServiceIcon, ServiceRow, ServiceSpecialty } from "@/data/services";
export { PRICE_AFTER_CONFIRM };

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
