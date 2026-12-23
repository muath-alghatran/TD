import "server-only";
/**
 * مصادر البحث الشامل في اللوحة (برومت v3.0 §5.1): رمز الطلب TD-، والجوال، ورقم التتبع، والقطعة. كل مصدر
 * يقرأ عبر المنفّذ بجلسة الموظف (RLS)، وروابط نتائجه من عقد الأقسام. الجوال في النتائج مخفي جزئياً لمن
 * لا يملك view_full_phone، والبحث بجزء من الرقم لا يعمل إلا لمن يملكها (الرقم الكامل يعمل للجميع).
 */
import { searchableArabic } from "@/lib/arabic-text";
import { maskPhone } from "@/lib/domain/address";
import { STAFF_STAGE_LABELS } from "@/lib/domain/transitions";
import type { AdminSearchQuery, AdminSearchResult } from "@/components/admin/shell/search";
import { ilike, type Executor } from "../exec/types";

const LIMIT = 8;

/** «%» و«_» و«\» في نص المستخدم حروف عادية في ilike */
export function likeEscape(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const CONTAINS = (text: string) => `%${likeEscape(text)}%`;

export interface SearchViewer {
  role: string;
  permissions: readonly string[];
}

const fullPhoneOf = (v: SearchViewer): boolean => v.role === "leader" || v.permissions.includes("view_full_phone");

/** الطلبات: رمز الطلب، جوال كامل، رقم طلب بلا TD، آخر أرقام الجوال (بالصلاحية)، اسم العميل أو السيارة */
export async function searchOrders(db: Executor, query: AdminSearchQuery, viewer: SearchViewer): Promise<AdminSearchResult[]> {
  const columns = ["id", "code", "stage", "customer_name", "customer_phone", "service_label", "vehicle_label", "submitted_at"] as const;
  const order = [{ column: "submitted_at" as const, ascending: false }];
  const intent = query.intent;
  const wide = fullPhoneOf(viewer);
  let rows;
  switch (intent.kind) {
    case "order_code":
      rows = await db.select("requests", { columns, filters: [{ column: "code", op: "eq", value: intent.code }], limit: 1 });
      break;
    case "phone":
      rows = await db.select("requests", { columns, filters: [{ column: "customer_phone", op: "eq", value: intent.phone }], order, limit: LIMIT });
      break;
    case "digits": {
      const byCode = await db.select("requests", { columns, filters: [ilike("code", `%${intent.digits.replace(/^0+/, "") || "0"}`)], order, limit: LIMIT });
      const byPhone = wide && intent.digits.length >= 4 ? await db.select("requests", { columns, filters: [ilike("customer_phone", CONTAINS(intent.digits))], order, limit: LIMIT }) : [];
      rows = [...byCode, ...byPhone.filter((p) => !byCode.some((c) => c.id === p.id))].slice(0, LIMIT);
      break;
    }
    case "code":
      return [];
    case "text": {
      const [byName, byVehicle] = await Promise.all([
        db.select("requests", { columns, filters: [ilike("customer_name", CONTAINS(query.text))], order, limit: LIMIT }),
        db.select("requests", { columns, filters: [ilike("vehicle_label", CONTAINS(query.text))], order, limit: LIMIT }),
      ]);
      rows = [...byName, ...byVehicle.filter((v) => !byName.some((n) => n.id === v.id))].slice(0, LIMIT);
      break;
    }
  }
  return rows.map((r) => ({
    id: r.id,
    title: `${r.code} — ${r.customer_name}`,
    subtitle: `${r.service_label}، ${r.vehicle_label}، ${wide ? r.customer_phone : maskPhone(r.customer_phone)}`,
    badge: STAFF_STAGE_LABELS[r.stage],
    href: `/orders/${encodeURIComponent(r.code)}`,
    icon: "clipboardList" as const,
  }));
}

/** العملاء: جوال كامل، أو جزء منه بالصلاحية، أو الاسم */
export async function searchCustomers(db: Executor, query: AdminSearchQuery, viewer: SearchViewer): Promise<AdminSearchResult[]> {
  const columns = ["id", "name", "phone", "blocked"] as const;
  const wide = fullPhoneOf(viewer);
  const intent = query.intent;
  let rows;
  if (intent.kind === "phone") {
    rows = await db.select("customers", { columns, filters: [{ column: "phone", op: "eq", value: intent.phone }], limit: LIMIT });
  } else if (intent.kind === "digits") {
    rows = wide && intent.digits.length >= 4 ? await db.select("customers", { columns, filters: [ilike("phone", CONTAINS(intent.digits))], limit: LIMIT }) : [];
  } else if (intent.kind === "text") {
    rows = await db.select("customers", { columns, filters: [ilike("name", CONTAINS(query.text))], limit: LIMIT });
  } else {
    return [];
  }
  return rows.map((c) => ({
    id: c.id,
    title: c.name?.trim() || "عميل بلا اسم",
    subtitle: wide ? c.phone : maskPhone(c.phone),
    badge: c.blocked ? "موقوف" : null,
    href: `/customers/${c.id}`,
    icon: "user" as const,
  }));
}

/** الشحنات: رقم التتبع أو رقم الشحنة عند الناقل أو وثيقة نقل المدن (جزء منه يكفي) */
export async function searchShipments(db: Executor, query: AdminSearchQuery): Promise<AdminSearchResult[]> {
  const intent = query.intent;
  const needle = intent.kind === "code" ? intent.code : intent.kind === "digits" ? intent.digits : null;
  if (!needle || needle.length < 4) return [];
  const columns = ["id", "request_id", "tracking_number", "carrier_name", "status", "transport_doc_no", "carrier_ref"] as const;
  const [byTracking, byDoc, byRef] = await Promise.all([
    db.select("shipments", { columns, filters: [ilike("tracking_number", CONTAINS(needle))], limit: LIMIT }),
    db.select("shipments", { columns, filters: [ilike("transport_doc_no", CONTAINS(needle))], limit: LIMIT }),
    db.select("shipments", { columns, filters: [ilike("carrier_ref", CONTAINS(needle))], limit: LIMIT }),
  ]);
  const seen = new Set<string>();
  const rows = [...byTracking, ...byDoc, ...byRef].filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true))).slice(0, LIMIT);
  const requestIds = [...new Set(rows.map((s) => s.request_id).filter((id): id is string => !!id))];
  const codes = new Map<string, string>();
  if (requestIds.length > 0) {
    for (const r of await db.select("requests", { columns: ["id", "code"], filters: [{ column: "id", op: "in", value: requestIds }] })) codes.set(r.id, r.code);
  }
  return rows.map((s) => ({
    id: s.id,
    title: s.tracking_number ?? s.transport_doc_no ?? s.carrier_ref ?? "شحنة",
    subtitle: [s.carrier_name, s.request_id ? codes.get(s.request_id) : null].filter(Boolean).join("، ") || null,
    badge: null,
    href: `/shipping/${s.id}`,
    icon: "truck" as const,
  }));
}

/**
 * القطع المنشورة بالاسم والمرادفات (التطبيع العربي نفسه). القائد يفتح أسعار القطعة، ومن يملك edit_catalog
 * يفتح الكتالوج، وغيرهما لا نتائج. (الكتالوج: ‎/catalog?part=<مفتاح>‎ حتى يحدد وكيله مساراً أدق.)
 */
export async function searchParts(db: Executor, query: AdminSearchQuery, viewer: SearchViewer): Promise<AdminSearchResult[]> {
  const leader = viewer.role === "leader";
  if (!leader && !viewer.permissions.includes("edit_catalog")) return [];
  if (query.intent.kind !== "text" && query.intent.kind !== "code") return [];
  const words = query.normalized.split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const rows = await db.select("part_types", { columns: ["key", "name", "synonyms", "system"], order: [{ column: "sort" }] });
  return rows
    .map((r) => {
      const name = searchableArabic(r.name);
      const hay = `${name} ${r.synonyms.map(searchableArabic).join(" ")} ${r.key.toLowerCase()}`;
      const hit = words.every((w) => hay.includes(w));
      const score = words.every((w) => name.includes(w)) ? 2 : hit ? 1 : 0;
      return { r, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, LIMIT)
    .map(({ r }) => ({
      id: r.key,
      title: r.name,
      subtitle: leader ? "أسعار القطعة" : "القطعة في الكتالوج",
      badge: null,
      href: leader ? `/prices/parts/${encodeURIComponent(r.key)}` : `/catalog?part=${encodeURIComponent(r.key)}`,
      icon: "wrench" as const,
    }));
}
