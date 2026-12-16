/**
 * جداول المحتوى العامة ووسم كل جدول (src/lib/data/tags.ts): قراءتها في Supabase مخزنة بهذه الوسوم، فكل
 * تعديل من اللوحة يستدعي revalidateContent بوسوم الجداول التي كتبها (contentTagsFor).
 * message_templates للموظفين وحدهم (RLS)، فتُقرأ بالجلسة لا بالزائر.
 */
import { TAGS, type DataTag } from "@/lib/data/tags";

export const CONTENT_TABLE_TAGS = {
  site: [TAGS.content, TAGS.settings],
  part_systems: [TAGS.content],
  part_categories: [TAGS.content],
  out_of_scope_terms: [TAGS.content],
  grades: [TAGS.content],
  services: [TAGS.services],
  diagram_zones: [TAGS.content],
  part_types: [TAGS.content],
  search_aliases: [TAGS.content],
  warranty_rules: [TAGS.content],
  vehicles: [TAGS.vehicles],
  vehicle_generations: [TAGS.vehicles],
  vehicle_images: [TAGS.vehicles],
  key_sets: [TAGS.keys],
  tasfiya_offers: [TAGS.offers],
  tasfiya_parts: [TAGS.offers],
  tasfiya_steps: [TAGS.offers],
  booking_rules: [TAGS.services, TAGS.settings],
  booking_periods: [TAGS.services, TAGS.settings],
  symptoms: [TAGS.content],
  dash_lights: [TAGS.content],
  faq: [TAGS.content],
  policies: [TAGS.policies],
  message_templates: [TAGS.content],
  settings: [TAGS.settings],
  prices: [TAGS.prices],
  origins: [TAGS.shipping],
  fee_zones: [TAGS.shipping],
  shipping_rates: [TAGS.shipping],
  cities: [TAGS.shipping],
  city_lanes: [TAGS.shipping],
} as const satisfies Record<string, readonly DataTag[]>;

export type ContentTable = keyof typeof CONTENT_TABLE_TAGS;

export const CONTENT_TABLES = Object.keys(CONTENT_TABLE_TAGS) as ContentTable[];

export function isContentTable(name: string): name is ContentTable {
  return Object.prototype.hasOwnProperty.call(CONTENT_TABLE_TAGS, name);
}

/** وسوم ما يلزم تحديثه بعد كتابة جداول بعينها (بلا تكرار) */
export function contentTagsFor(tables: readonly ContentTable[]): DataTag[] {
  return [...new Set(tables.flatMap((t) => CONTENT_TABLE_TAGS[t]))];
}
