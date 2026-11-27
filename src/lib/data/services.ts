import { SERVICES, type ServiceRow } from "@/data/services";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { ServiceIcon, ServiceRow } from "@/data/services";

/** خدمات الحجز المنشورة بترتيبها */
export const listServices = defineReader("listServices", TAGS.services, (): ServiceRow[] =>
  SERVICES.filter((s) => s.published).sort((a, b) => a.sort - b.sort),
);

export const getService = defineReader("getService", TAGS.services, (slug: string): ServiceRow | null =>
  SERVICES.find((s) => s.slug === slug && s.published) ?? null,
);
