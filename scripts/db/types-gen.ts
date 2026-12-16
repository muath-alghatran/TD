/**
 * يولّد قسم الجداول في src/lib/db/types.ts من المخطط نفسه: الأعمدة بأسمائها وأنواعها، وقيم القيود
 * (check ... in (...)) أنواع اتحاد، وأعمدة jsonb المعروفة بأشكالها. يستعمله scripts/db/build-types.ts
 * واختبار src/lib/db/sql/types.test.ts الذي يكشف الملف القديم.
 */
import type { TestDb } from "../../src/lib/db/sql/harness";

export const TYPES_FILE_MARKER_START = "/* <generated:tables> — لا تعدّل هذا القسم يدوياً */";
export const TYPES_FILE_MARKER_END = "/* </generated:tables> */";

/** أعمدة jsonb بأشكالها المكتوبة في القسم اليدوي */
const JSON_COLUMN_TYPES: Readonly<Record<string, string>> = {
  "part_types.default_box": "DefaultBox",
  "site.opening_periods": "OpeningPeriodJson[]",
  "carts.items": "CartItem[]",
  "requests.details": "RequestDetailJson[]",
  "requests.fee_basis": "FeeBasis",
  "requests.approval_snapshot": "ApprovalSnapshot",
  "requests.kashfiya": "KashfiyaJson",
  "request_items.vehicle": "ItemVehicle",
  "customer_vehicles.plate": "Json",
  "invoices.lines": "InvoiceLine[]",
  "invoices.seller": "InvoiceSeller",
  "invoices.buyer": "InvoiceBuyer",
  "cities.carrier_codes": "Record<string, string>",
  "cities.delivery_method": "Record<string, \"door\" | \"branch\" | \"freight_office\">",
  "tasfiya_offers.prices": "Record<string, null>",
  "returns.items": "{ request_item_id: string; quantity?: number }[]",
};

interface ColumnInfo {
  table_name: string;
  column_name: string;
  is_nullable: "YES" | "NO";
  data_type: string;
  udt_name: string;
}

function pascal(name: string): string {
  return name
    .split("_")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
}

function scalarType(udt: string): string {
  switch (udt) {
    case "int2":
    case "int4":
    case "int8":
    case "numeric":
    case "float4":
    case "float8":
      return "number";
    case "bool":
      return "boolean";
    case "json":
    case "jsonb":
      return "Json";
    default:
      return "string";
  }
}

/** قيم اتحاد من قيد مثل CHECK ((stage = ANY (ARRAY['a'::text, 'b'::text]))) */
function parseCheckUnions(defs: { table: string; def: string }[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const { table, def } of defs) {
    const any = /\(\(?\(?([a-z_]+)\)? = ANY \(ARRAY\[([^\]]+)\]\)\)/.exec(def);
    if (any) {
      const values = [...any[2].matchAll(/'([^']*)'::text/g)].map((m) => m[1]);
      if (values.length > 0 && !def.includes(" OR ") && !def.includes(" AND ")) {
        out.set(`${table}.${any[1]}`, values);
      }
    }
  }
  return out;
}

export async function buildTablesSection(t: TestDb): Promise<string> {
  const columns = await t.query<ColumnInfo>(
    `select c.table_name, c.column_name, c.is_nullable, c.data_type, c.udt_name
     from information_schema.columns c
     join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
     where c.table_schema = 'public' and tb.table_type = 'BASE TABLE'
     order by c.table_name, c.ordinal_position`,
  );
  const checks = await t.query<{ table: string; def: string }>(
    `select cl.relname as table, pg_get_constraintdef(co.oid) as def
     from pg_constraint co
     join pg_class cl on cl.oid = co.conrelid
     join pg_namespace n on n.oid = cl.relnamespace
     where n.nspname = 'public' and co.contype = 'c'
     order by cl.relname, co.conname`,
  );
  const unions = parseCheckUnions(checks);
  const tables = [...new Set(columns.map((c) => c.table_name))];
  const lines: string[] = [];
  for (const table of tables) {
    lines.push(`/** جدول ${table} */`);
    lines.push(`export interface ${pascal(table)}Row {`);
    for (const c of columns.filter((x) => x.table_name === table)) {
      const key = `${table}.${c.column_name}`;
      let type: string;
      if (JSON_COLUMN_TYPES[key]) {
        type = JSON_COLUMN_TYPES[key];
      } else if (unions.has(key)) {
        type = unions
          .get(key)!
          .map((v) => JSON.stringify(v))
          .join(" | ");
      } else if (c.data_type === "ARRAY") {
        const inner = scalarType(c.udt_name.replace(/^_/, ""));
        type = `${inner}[]`;
      } else {
        type = scalarType(c.udt_name);
      }
      const nullable = c.is_nullable === "YES" ? " | null" : "";
      const name = /^[a-z_][a-z0-9_]*$/.test(c.column_name) ? c.column_name : JSON.stringify(c.column_name);
      lines.push(`  ${name}: ${type}${nullable};`);
    }
    lines.push("}");
    lines.push("");
  }
  lines.push("/** كل الجداول باسمها */");
  lines.push("export interface Tables {");
  for (const table of tables) lines.push(`  ${table}: ${pascal(table)}Row;`);
  lines.push("}");
  lines.push("");
  lines.push("export type TableName = keyof Tables;");
  return lines.join("\n");
}

/** يستبدل القسم المولَّد في نص الملف */
export function replaceTablesSection(fileText: string, section: string): string {
  const start = fileText.indexOf(TYPES_FILE_MARKER_START);
  const end = fileText.indexOf(TYPES_FILE_MARKER_END);
  if (start < 0 || end < start) throw new Error("علامتا القسم المولَّد غير موجودتين في src/lib/db/types.ts");
  return `${fileText.slice(0, start + TYPES_FILE_MARKER_START.length)}\n\n${section}\n${fileText.slice(end)}`;
}
