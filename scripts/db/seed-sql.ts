/**
 * نص supabase/seed.sql من src/data (كل جداول المحتوى) ومن src/lib/db/sql/seed-defaults.ts (الإعدادات
 * والمدن والمصدران وأهلية الشحن) ومن src/lib/domain (الصلاحيات وجدول الانتقالات). كل إدراج on conflict do nothing: البذرة تُعاد
 * بلا تكرار ولا تمسح تعديلات اللوحة. القيم الناقصة null. يكتبه scripts/db/build-seed.ts، واختبار
 * src/lib/db/sql/seed.test.ts يكشف الملف القديم.
 */
import { BOOKING_RULES } from "../../src/data/booking";
import { DASH_LIGHTS } from "../../src/data/dash-lights";
import { DIAGRAM_ZONE_ROWS } from "../../src/data/diagram-zones";
import { FAQ } from "../../src/data/faq";
import { GRADES } from "../../src/data/grades";
import { KEY_SETS } from "../../src/data/key-sets";
import { MAINTENANCE_DOCUMENTS } from "../../src/data/maintenance-documents";
import { MESSAGE_TEMPLATES } from "../../src/data/messages";
import { OUT_OF_SCOPE_TERMS, PART_CATEGORIES } from "../../src/data/part-categories";
import { PART_OFFERS } from "../../src/data/part-offers";
import { PART_SYSTEMS } from "../../src/data/part-systems";
import { PART_TYPES } from "../../src/data/part-types";
import { SEARCH_ALIASES } from "../../src/data/search-aliases";
import { SERVICES } from "../../src/data/services";
import { SITE } from "../../src/data/site";
import { SYMPTOMS } from "../../src/data/symptoms";
import { TASFIYA_OFFERS, TASFIYA_PARTS, TASFIYA_STEPS } from "../../src/data/tasfiya-offers";
import { VEHICLE_GENERATIONS } from "../../src/data/vehicle-generations";
import { VEHICLE_IMAGES } from "../../src/data/vehicle-images";
import { VEHICLES } from "../../src/data/vehicles";
import { WARRANTY_RULES } from "../../src/data/warranty-rules";
import {
  CITY_SEEDS,
  COUNTER_SCOPES,
  INITIAL_SETTINGS,
  ORIGIN_SEEDS,
  PART_TYPE_SHIPPING_DEFAULTS,
  POLICY_SEEDS,
} from "../../src/lib/db/sql/seed-defaults";
import { PERMISSIONS } from "../../src/lib/domain/permissions";
import { TRANSITIONS } from "../../src/lib/domain/transitions";

/** json_value: jsonb لا يقبل null في العمود، فـ null يُكتب قيمة JSON null */
type ColType = "text" | "int" | "bool" | "jsonb" | "json_value" | "text[]" | "smallint[]" | "uuid[]" | "timestamptz";

function quote(text: string): string {
  return `'${text.replace(/'/g, "''")}'`;
}

export function sqlLiteral(value: unknown, type: ColType): string {
  if (type === "json_value") return `${quote(JSON.stringify(value ?? null))}::jsonb`;
  if (value === null || value === undefined) return "null";
  switch (type) {
    case "int":
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`قيمة رقمية غير صالحة: ${String(value)}`);
      return String(value);
    case "bool":
      return value ? "true" : "false";
    case "jsonb":
      return `${quote(JSON.stringify(value))}::jsonb`;
    case "text[]":
    case "uuid[]":
      if (!Array.isArray(value)) throw new Error("مصفوفة متوقعة");
      return value.length === 0
        ? `'{}'::${type}`
        : `array[${value.map((v) => quote(String(v))).join(", ")}]::${type}`;
    case "smallint[]":
      if (!Array.isArray(value)) throw new Error("مصفوفة متوقعة");
      return value.length === 0 ? "'{}'::smallint[]" : `array[${value.map((v) => Number(v)).join(", ")}]::smallint[]`;
    case "timestamptz":
      return `${quote(String(value))}::timestamptz`;
    default:
      return quote(String(value));
  }
}

type Columns = Readonly<Record<string, ColType>>;

function insert(table: string, columns: Columns, rows: readonly Record<string, unknown>[]): string {
  const names = Object.keys(columns);
  if (rows.length === 0) return `-- ${table}: لا صفوف\n`;
  const values = rows.map((r) => `  (${names.map((n) => sqlLiteral(r[n], columns[n])).join(", ")})`);
  const cols = names.map((n) => (/^[a-z_][a-z0-9_]*$/.test(n) && !["from", "to"].includes(n) ? n : `"${n}"`)).join(", ");
  return `insert into public.${table} (${cols}) values\n${values.join(",\n")}\non conflict do nothing;\n`;
}

const SAMPLE_DOCUMENT_ID = "00000000-0000-4000-8000-000000000001";

export function buildSeedSql(): string {
  const parts: string[] = [];
  parts.push(
    [
      "-- مولَّد من src/data وsrc/lib/db/sql/seed-defaults.ts بالأمر npx tsx scripts/db/build-seed.ts — لا تعدّله يدوياً.",
      "-- يُعاد بلا تكرار ولا يمسح تعديلات اللوحة (on conflict do nothing). لا أسعار ولا تكاليف ولا ناقلين مخترعون.",
      "",
      "select set_config('td.seeding', 'on', false);",
      "",
    ].join("\n"),
  );

  // ===== الإدارة =====
  parts.push(
    insert(
      "permissions",
      { key: "text", label: "text", grantable: "bool", sort: "int" },
      PERMISSIONS.map((p, i) => ({ key: p.key, label: p.label, grantable: p.grantable, sort: i + 1 })),
    ),
  );
  parts.push(insert("settings", { key: "text", value: "json_value", is_public: "bool" }, INITIAL_SETTINGS.map((s) => ({ ...s }))));
  parts.push(insert("invoice_counters", { scope: "text", last_value: "int" }, COUNTER_SCOPES.map((scope) => ({ scope, last_value: 0 }))));

  // ===== المحتوى =====
  parts.push(
    insert(
      "site",
      {
        id: "int", name_ar: "text", name_en: "text", code: "text", legal_name: "text", unified_number: "text", city: "text",
        whatsapp: "text", phone_e164: "text", phone_display: "text", map_url: "text", address: "text", vat_inclusive: "bool",
        business_platform_id: "text", municipal_license: "text", closed_weekdays: "smallint[]", opening_periods: "jsonb",
        reply_within_hours: "int", tow_policy: "text", tow_scope: "text", tow_excludes: "text",
      },
      [{ id: 1, ...SITE }],
    ),
  );
  parts.push(insert("part_systems", { key: "text", name: "text", hint: "text", icon: "text", sort: "int" }, PART_SYSTEMS.map((r) => ({ ...r }))));
  parts.push(
    insert("part_categories", { key: "text", system: "text", name: "text", published: "bool", sort: "int" }, PART_CATEGORIES.map((r) => ({ ...r }))),
  );
  parts.push(
    insert(
      "out_of_scope_terms",
      { term: "text", sort: "int" },
      [...new Set(OUT_OF_SCOPE_TERMS)].map((term, i) => ({ term, sort: i + 1 })),
    ),
  );
  parts.push(insert("grades", { key: "text", name: "text", sort: "int" }, GRADES.map((r) => ({ ...r }))));
  parts.push(
    insert(
      "services",
      { slug: "text", specialty: "text", name: "text", hint: "text", icon: "text", sort: "int", published: "bool" },
      SERVICES.map((r) => ({ ...r })),
    ),
  );
  parts.push(
    insert(
      "diagram_zones",
      { id: "text", n: "int", layer: "text", name: "text", parts: "text[]", booking_service: "text" },
      DIAGRAM_ZONE_ROWS.map((r) => ({ ...r, parts: [...r.parts] })),
    ),
  );
  parts.push(
    insert(
      "part_types",
      {
        key: "text", category_key: "text", system: "text", name: "text", synonyms: "text[]", common: "bool", zone_id: "text",
        near_zone_id: "text", glyph: "text", image_url: "text", published: "bool", scope_note: "text", sort: "int",
        default_box: "jsonb", ship_policy: "text", separate_carton: "bool", carrier_approval_required: "bool", vin_exempt: "bool",
      },
      PART_TYPES.map((r) => {
        const ship = PART_TYPE_SHIPPING_DEFAULTS[r.key] ?? {};
        return {
          ...r,
          default_box: null,
          ship_policy: ship.ship_policy ?? "ship",
          separate_carton: ship.separate_carton ?? false,
          carrier_approval_required: ship.carrier_approval_required ?? false,
          vin_exempt: false,
        };
      }),
    ),
  );
  parts.push(
    insert(
      "search_aliases",
      { term: "text", target_kind: "text", target: "text", label: "text", hint: "text", hidden: "bool", sort: "int" },
      SEARCH_ALIASES.map((r) => ({ ...r })),
    ),
  );
  parts.push(
    insert("warranty_rules", { category_key: "text", grade_key: "text", months: "int" }, WARRANTY_RULES.map((r) => ({ ...r }))),
  );
  parts.push(
    insert(
      "vehicles",
      { slug: "text", brand_ar: "text", model_ar: "text", brand_en: "text", model_en: "text", priority: "text", body: "text", enabled: "bool", sort: "int" },
      VEHICLES.map((r, i) => ({ ...r, sort: i + 1 })),
    ),
  );
  parts.push(
    insert(
      "vehicle_generations",
      { id: "text", vehicle_slug: "text", code: "text", label: "text", year_from: "int", year_to: "int", body: "text", verified: "bool", sort: "int" },
      VEHICLE_GENERATIONS.map((r, i) => ({ ...r, sort: i + 1 })),
    ),
  );
  parts.push(
    insert(
      "vehicle_images",
      { generation_id: "text", image_url: "text", alt: "text", sort: "int" },
      VEHICLE_IMAGES.map((r, i) => ({ ...r, sort: i + 1 })),
    ),
  );
  parts.push(
    insert(
      "key_sets",
      { id: "text", generation_id: "text", key_type: "text", name: "text", image_url: "text", price: "int", warranty_months: "int", published: "bool", sort: "int" },
      KEY_SETS.map((r, i) => ({ ...r, sort: i + 1 })),
    ),
  );
  parts.push(
    insert(
      "tasfiya_offers",
      { slug: "text", title: "text", vehicle_slug: "text", year_from: "int", year_to: "int", prices: "jsonb", published: "bool", sort: "int" },
      TASFIYA_OFFERS.map((r) => ({ ...r })),
    ),
  );
  parts.push(
    insert(
      "tasfiya_parts",
      { key: "text", name: "text", note: "text", category_key: "text", sort: "int" },
      TASFIYA_PARTS.map((r, i) => ({ ...r, sort: i + 1 })),
    ),
  );
  parts.push(insert("tasfiya_steps", { n: "int", text: "text" }, TASFIYA_STEPS.map((r) => ({ ...r }))));
  parts.push(
    insert(
      "booking_rules",
      { id: "int", closed_weekdays: "smallint[]", week_starts_on: "int", window_months: "int", min_lead_days: "int" },
      [{ id: 1, ...BOOKING_RULES }],
    ),
  );
  parts.push(
    insert(
      "booking_periods",
      { key: "text", name: "text", from: "text", to: "text", slots: "text[]", sort: "int" },
      BOOKING_RULES.periods.map((p, i) => ({ ...p, sort: i + 1 })),
    ),
  );
  parts.push(
    insert(
      "symptoms",
      { id: "text", text: "text", specialty: "text", service_slug: "text", urgency: "text", note: "text", sort: "int" },
      SYMPTOMS.map((r) => ({ ...r })),
    ),
  );
  parts.push(
    insert(
      "dash_lights",
      { id: "text", name: "text", color: "text", meaning: "text", action: "text", service_slug: "text", sort: "int" },
      DASH_LIGHTS.map((r) => ({ ...r })),
    ),
  );
  parts.push(insert("faq", { id: "text", scopes: "text[]", q: "text", a: "text", sort: "int" }, FAQ.map((r) => ({ ...r }))));
  parts.push(
    insert(
      "policies",
      { slug: "text", title: "text", body: "text", status: "text", version: "int" },
      POLICY_SEEDS.map((p) => ({ ...p, body: null, status: "draft", version: 1 })),
    ),
  );
  parts.push(
    insert(
      "message_templates",
      { key: "text", name: "text", body: "text", sort: "int" },
      MESSAGE_TEMPLATES.map((r, i) => ({ ...r, sort: i + 1 })),
    ),
  );
  parts.push(
    insert(
      "maintenance_documents",
      {
        id: "text", token: "text", number: "text", request_id: "text", issued_at: "timestamptz", sample: "bool", status: "text",
        customer_phone: "text", vehicle: "jsonb", services: "text[]", parts: "jsonb", electrical_readings: "jsonb",
        alignment_readings: "jsonb", photos: "jsonb", warranty_items: "jsonb",
      },
      MAINTENANCE_DOCUMENTS.map((d, i) => ({
        ...d,
        id: i === 0 && d.id === "doc-sample" ? SAMPLE_DOCUMENT_ID : d.id,
        issued_at: /^\d{4}-\d{2}-\d{2}$/.test(d.issued_at) ? `${d.issued_at}T00:00:00+03:00` : d.issued_at,
      })),
    ),
  );

  // ===== الأسعار: عروض القطع كما في src/data/part-offers.ts (السعر والضمان فارغان، والتوفر كما هو) =====
  parts.push(
    insert(
      "prices",
      { item_type: "text", item_ref: "text", grade: "text", generation_id: "text", price: "int", warranty_months: "int", available: "bool" },
      PART_OFFERS.map((o) => ({
        item_type: "part",
        item_ref: o.part_key,
        grade: o.grade,
        generation_id: null,
        price: o.price,
        warranty_months: o.warranty_months,
        available: o.available,
      })),
    ),
  );

  // ===== الانتقالات والمدن والمصدران =====
  // صفوف TRANSITIONS في src/lib/domain/transitions.ts حرفياً وبترتيبها (الخطة §6)
  parts.push(
    insert(
      "stage_transitions",
      { kind: "text", from_stage: "text", to_stage: "text", permission: "text", requires: "text[]" },
      TRANSITIONS.map((t) => ({ kind: t.kind, from_stage: t.from_stage, to_stage: t.to_stage, permission: t.permission, requires: [...t.requires] })),
    ),
  );
  parts.push(insert("origins", { id: "text", name: "text", city: "text", sort: "int" }, ORIGIN_SEEDS.map((o) => ({ ...o }))));
  parts.push(insert("cities", { id: "text", name_ar: "text", sort: "int" }, CITY_SEEDS.map((c) => ({ ...c }))));

  parts.push("select set_config('td.seeding', '', false);\n");
  return parts.join("\n");
}
