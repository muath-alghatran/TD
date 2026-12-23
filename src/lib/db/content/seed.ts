import "server-only";
/**
 * صفوف البذرة بشكل جداول القاعدة، من src/data ومن src/lib/db/sql/seed-defaults.ts — نفس ما يكتبه
 * scripts/db/seed-sql.ts في supabase/seed.sql (الترتيب sort = موضع الصف في المصفوفة حيث لا عمود ترتيب في
 * الملف). تُقرأ وقت البناء بلا Supabase، وعند خطأ Supabase (قاعدة غير مرحّلة)، واختبار content.test.ts
 * يطابقها مع القاعدة المحلية بعد البذرة.
 */
import { BOOKING_RULES } from "@/data/booking";
import { DASH_LIGHTS } from "@/data/dash-lights";
import { DIAGRAM_ZONE_ROWS } from "@/data/diagram-zones";
import { FAQ } from "@/data/faq";
import { GRADES } from "@/data/grades";
import { KEY_SETS } from "@/data/key-sets";
import { MESSAGE_TEMPLATES } from "@/data/messages";
import { OUT_OF_SCOPE_TERMS, PART_CATEGORIES } from "@/data/part-categories";
import { PART_OFFERS } from "@/data/part-offers";
import { PART_SYSTEMS } from "@/data/part-systems";
import { PART_TYPES } from "@/data/part-types";
import { SEARCH_ALIASES } from "@/data/search-aliases";
import { SERVICES } from "@/data/services";
import { SITE } from "@/data/site";
import { SYMPTOMS } from "@/data/symptoms";
import { TASFIYA_OFFERS, TASFIYA_PARTS, TASFIYA_STEPS } from "@/data/tasfiya-offers";
import { VEHICLE_GENERATIONS } from "@/data/vehicle-generations";
import { VEHICLE_IMAGES } from "@/data/vehicle-images";
import { VEHICLES } from "@/data/vehicles";
import { WARRANTY_RULES } from "@/data/warranty-rules";
import { CITY_SEEDS, INITIAL_SETTINGS, ORIGIN_SEEDS, PART_TYPE_SHIPPING_DEFAULTS, POLICY_SEEDS } from "../sql/seed-defaults";
import type { Json, Tables } from "../types";
import type { ContentTable } from "./tables";

/** updated_at لصفوف البذرة في الذاكرة (لا يُعرض) */
export const SEED_UPDATED_AT = "2026-12-16T00:00:00+00:00";

const AT = SEED_UPDATED_AT;

type SeedBuilders = { [N in ContentTable]: () => Tables[N][] };

const BUILDERS: SeedBuilders = {
  site: () => [{ id: 1, ...SITE, closed_weekdays: [...SITE.closed_weekdays], opening_periods: SITE.opening_periods.map((p) => ({ ...p })), updated_at: AT }],
  part_systems: () => PART_SYSTEMS.map((r) => ({ ...r, updated_at: AT })),
  part_categories: () => PART_CATEGORIES.map((r) => ({ ...r, updated_at: AT })),
  out_of_scope_terms: () => [...new Set(OUT_OF_SCOPE_TERMS)].map((term, i) => ({ term, sort: i + 1, updated_at: AT })),
  grades: () => GRADES.map((r) => ({ ...r, updated_at: AT })),
  services: () => SERVICES.map((r) => ({ ...r, updated_at: AT })),
  diagram_zones: () => DIAGRAM_ZONE_ROWS.map((r) => ({ ...r, parts: [...r.parts], updated_at: AT })),
  part_types: () =>
    PART_TYPES.map((r) => {
      const ship = PART_TYPE_SHIPPING_DEFAULTS[r.key] ?? {};
      return {
        ...r,
        synonyms: [...r.synonyms],
        default_box: null,
        ship_policy: ship.ship_policy ?? "ship",
        separate_carton: ship.separate_carton ?? false,
        carrier_approval_required: ship.carrier_approval_required ?? false,
        vin_exempt: false,
        updated_at: AT,
      };
    }),
  search_aliases: () => SEARCH_ALIASES.map((r) => ({ ...r, updated_at: AT })),
  warranty_rules: () => WARRANTY_RULES.map((r) => ({ ...r, updated_at: AT })),
  vehicles: () => VEHICLES.map((r, i) => ({ ...r, sort: i + 1, updated_at: AT })),
  vehicle_generations: () => VEHICLE_GENERATIONS.map((r, i) => ({ ...r, sort: i + 1, updated_at: AT })),
  vehicle_images: () => VEHICLE_IMAGES.map((r, i) => ({ ...r, sort: i + 1, updated_at: AT })),
  key_sets: () => KEY_SETS.map((r, i) => ({ ...r, price: null, warranty_months: null, sort: i + 1, updated_at: AT })),
  tasfiya_offers: () => TASFIYA_OFFERS.map((r) => ({ ...r, prices: { agency: null, first: null }, updated_at: AT })),
  tasfiya_parts: () => TASFIYA_PARTS.map((r, i) => ({ ...r, sort: i + 1, updated_at: AT })),
  tasfiya_steps: () => TASFIYA_STEPS.map((r) => ({ ...r, updated_at: AT })),
  booking_rules: () => [
    {
      id: 1,
      closed_weekdays: [...BOOKING_RULES.closed_weekdays],
      week_starts_on: BOOKING_RULES.week_starts_on,
      window_months: BOOKING_RULES.window_months,
      min_lead_days: BOOKING_RULES.min_lead_days,
      updated_at: AT,
    },
  ],
  booking_periods: () => BOOKING_RULES.periods.map((p, i) => ({ ...p, slots: [...p.slots], sort: i + 1, updated_at: AT })),
  symptoms: () => SYMPTOMS.map((r) => ({ ...r, updated_at: AT })),
  dash_lights: () => DASH_LIGHTS.map((r) => ({ ...r, updated_at: AT })),
  faq: () => FAQ.map((r) => ({ ...r, scopes: [...r.scopes], updated_at: AT })),
  policies: () =>
    POLICY_SEEDS.map((p) => ({ slug: p.slug, title: p.title, body: null, status: "draft" as const, version: 1, approved_at: null, approved_by: null, updated_at: AT })),
  message_templates: () => MESSAGE_TEMPLATES.map((r, i) => ({ ...r, sort: i + 1, updated_at: AT })),
  settings: () => INITIAL_SETTINGS.map((s) => ({ key: s.key, value: s.value as Json, is_public: s.is_public, updated_at: AT, updated_by: null })),
  prices: () =>
    PART_OFFERS.map((o) => ({
      id: `seed:part:${o.part_key}:${o.grade}`,
      item_type: "part" as const,
      item_ref: o.part_key,
      grade: o.grade,
      generation_id: null,
      price: o.price,
      warranty_months: o.warranty_months,
      available: o.available,
      updated_at: AT,
      updated_by: null,
    })),
  origins: () => ORIGIN_SEEDS.map((o) => ({ id: o.id, name: o.name, city: o.city, short_address: null, phone: null, notes: null, sort: o.sort, updated_at: AT })),
  fee_zones: () => [],
  shipping_rates: () => [],
  cities: () =>
    CITY_SEEDS.map((c) => ({
      id: c.id,
      name_ar: c.name_ar,
      name_en: null,
      region: null,
      kind: "city" as const,
      is_remote: false,
      trust_factor: null,
      fee_zone_id: null,
      carrier_codes: {},
      delivery_method: {},
      active: false,
      sort: c.sort,
      updated_at: AT,
    })),
  city_lanes: () => [],
};

/** صفوف البذرة لجدول محتوى (نسخ جديدة في كل نداء) */
export function seedRows<N extends ContentTable>(table: N): Tables[N][] {
  return BUILDERS[table]();
}
