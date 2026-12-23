/**
 * سجل النشاط (برومت v3.0 §5.9): أسماء الأفعال والكيانات بالعربي، وملخص «قبل ← بعد» للتغيير، وتصدير CSV
 * بترميز UTF-8 وعلامة BOM ليفتحه Excel بالعربي، مع حماية خلايا الصيغ (= + - @). صافٍ وآمن للمتصفح.
 */
import { guardCsvFormula } from "@/lib/csv";
import type { Json } from "@/lib/db/types";
import { formatRiyadhClock, riyadhDate } from "@/lib/domain/working-hours";

export const ENTITY_LABELS: Readonly<Record<string, string>> = {
  requests: "طلب",
  request_items: "بند طلب",
  prices: "سعر",
  price_costs: "تكلفة",
  price_requests: "طلب تسعير",
  discount_requests: "طلب خصم",
  payments: "دفعة",
  invoices: "فاتورة",
  customers: "عميل",
  customer_notes: "ملاحظة عميل",
  staff: "موظف",
  staff_permissions: "صلاحيات موظف",
  settings: "إعداد",
  policies: "سياسة",
  cash_closings: "إغلاق كاش",
  shipments: "شحنة",
  request_item_costs: "تكلفة بند",
  maintenance_documents: "وثيقة صيانة",
};

export const ACTION_LABELS: Readonly<Record<string, string>> = {
  "request.stage": "تغيير مرحلة طلب",
  "request.force_stage": "نقل طلب بقوة القائد",
  "request.add_items": "إضافة بنود لطلب",
  "request.item_restore": "إعادة بند محذوف",
  "request.item_unavailable": "بند غير متوفر",
  "request.payment_link_sent": "إرسال رابط دفع",
  "request.reschedule": "تغيير موعد طلب",
  "request.tow_band": "شريحة سطحة",
  "request.tow_driver": "سائق السطحة",
  "payment.confirm": "تأكيد دفع",
  "payment.refund": "استرداد",
  "invoice.issue": "إصدار فاتورة",
  "invoice.credit_note": "إشعار دائن",
  "invoice.token_revoked": "إيقاف رابط فاتورة",
  "price.set": "تعديل سعر",
  "price.set_model": "سعر لكل أجيال موديل",
  "price.cost": "تعديل تكلفة",
  "price.batch": "تعديل أسعار دفعة",
  "price_request.resolve": "حسم طلب تسعير",
  "discount.request": "طلب خصم",
  "discount.decide": "قرار خصم",
  "customer.block": "حظر أو فك حظر عميل",
  "staff.insert": "إنشاء موظف",
  "staff.update": "تعديل موظف",
  "staff.delete": "حذف موظف",
  "staff_permissions.insert": "منح صلاحية",
  "staff_permissions.delete": "سحب صلاحية",
  "settings.insert": "إضافة إعداد",
  "settings.update": "تعديل إعداد",
  "customer_notes.insert": "إضافة ملاحظة عميل",
  "customer_notes.delete": "حذف ملاحظة عميل",
};

export function entityLabel(entity: string): string {
  return ENTITY_LABELS[entity] ?? entity;
}

/** اسم الفعل بالعربي، وغير المعروف بصيغته الخام («table.op») */
export function actionLabel(action: string): string {
  const known = ACTION_LABELS[action];
  if (known) return known;
  const [table, op] = action.split(".");
  const verb = op === "insert" ? "إضافة" : op === "update" ? "تعديل" : op === "delete" ? "حذف" : op === "edit" ? "تعديل" : null;
  return verb && table ? `${verb} ${entityLabel(table)}` : action;
}

const HIDDEN_KEYS = new Set(["updated_at", "created_at"]);

function isObject(v: Json | null | undefined): v is { [key: string]: Json } {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function show(value: Json | undefined): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "string") return value.length > 80 ? `${value.slice(0, 77)}…` : value;
  if (typeof value === "number") return String(value);
  const text = JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 77)}…` : text;
}

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

/** الحقول التي تغيّرت بين قبل وبعد (الإدراج: كل الحقول، والحذف: كل الحقول بقيمها السابقة) */
export function changedFields(before: Json | null, after: Json | null): FieldChange[] {
  const b = isObject(before) ? before : {};
  const a = isObject(after) ? after : {};
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !HIDDEN_KEYS.has(k));
  const out: FieldChange[] = [];
  for (const key of keys) {
    if (JSON.stringify(b[key]) === JSON.stringify(a[key])) continue;
    out.push({ field: key, before: show(b[key]), after: show(a[key]) });
  }
  return out;
}

/** ملخص سطر واحد: «حقل: قبل ← بعد» لأول 3 حقول */
export function changeSummary(before: Json | null, after: Json | null): string {
  const changes = changedFields(before, after);
  if (changes.length === 0) return "";
  const head = changes.slice(0, 3).map((c) => `${c.field}: ${c.before} ← ${c.after}`);
  return changes.length > 3 ? `${head.join(" · ")} (+${changes.length - 3})` : head.join(" · ");
}

/* ───────────── CSV ───────────── */

export const CSV_BOM = "\uFEFF";

/** خلية CSV: تحصين الصيغ في Excel، ثم اقتباس عند الفاصلة أو الاقتباس أو السطر الجديد */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : typeof value === "string" ? value : typeof value === "object" ? JSON.stringify(value) : String(value);
  text = guardCsvFormula(text);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export interface CsvActivityRow {
  at: string;
  actor_name: string;
  actor_type: string;
  action: string;
  entity: string;
  entity_id: string | null;
  before: Json | null;
  after: Json | null;
  ip: string | null;
}

export const ACTIVITY_CSV_HEADERS = ["التاريخ", "الوقت", "الفاعل", "نوع الفاعل", "الفعل", "الكيان", "المعرّف", "قبل", "بعد", "العنوان"] as const;

const ACTOR_TYPE_LABELS: Readonly<Record<string, string>> = { staff: "موظف", customer: "عميل", system: "النظام" };

/** ملف CSV كاملاً بعلامة BOM وسطر ترويسة، وسطر لكل فعل (التاريخ والوقت بتوقيت الرياض بأرقام لاتينية) */
export function activityCsv(rows: readonly CsvActivityRow[]): string {
  const lines = [ACTIVITY_CSV_HEADERS.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        riyadhDate(r.at),
        formatRiyadhClock(r.at),
        r.actor_name,
        ACTOR_TYPE_LABELS[r.actor_type] ?? r.actor_type,
        actionLabel(r.action),
        entityLabel(r.entity),
        r.entity_id,
        r.before,
        r.after,
        r.ip,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${CSV_BOM}${lines.join("\r\n")}\r\n`;
}

/* ───────────── الجهاز ───────────── */

/** «آيباد · Safari» من ترويسة المتصفح: وصف قصير للجهاز، وبلا ترويسة «غير معروف» */
export function deviceLabel(userAgent: string | null | undefined): string {
  if (!userAgent) return "جهاز غير معروف";
  const ua = userAgent;
  const device = /iPad/i.test(ua) ? "آيباد" : /iPhone/i.test(ua) ? "آيفون" : /Android/i.test(ua) ? (/Mobile/i.test(ua) ? "جوال أندرويد" : "تابلت أندرويد") : /Windows/i.test(ua) ? "ويندوز" : /Macintosh|Mac OS X/i.test(ua) ? "ماك" : /Linux/i.test(ua) ? "لينكس" : "جهاز";
  const browser = /Edg\//i.test(ua) ? "Edge" : /OPR\/|Opera/i.test(ua) ? "Opera" : /Chrome\/|CriOS/i.test(ua) ? "Chrome" : /Firefox\/|FxiOS/i.test(ua) ? "Firefox" : /Safari\//i.test(ua) ? "Safari" : null;
  return browser ? `${device} · ${browser}` : device;
}
