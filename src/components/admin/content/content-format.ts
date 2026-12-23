/**
 * تسميات شاشات المحتوى ودوالها الصافية (آمنة للخادم والمتصفح): أسماء الجداول في السجل، ومسارات صفحات
 * السياسات في الموقع، وسطر يلخّص تعديلاً مسجّلاً في content_versions.
 */
import type { VersionView } from "@/lib/db/admin/content";

export type { VersionView };

export const TABLE_LABELS = {
  faq: "الأسئلة الشائعة",
  policies: "السياسات",
  message_templates: "قوالب الرسائل",
  site: "نصوص السطحة",
} as const;

export const FIELD_LABELS: Readonly<Record<string, string>> = {
  scopes: "أماكن الظهور",
  q: "السؤال",
  a: "الجواب",
  sort: "الترتيب",
  title: "العنوان",
  body: "النص",
  status: "الحالة",
  version: "النسخة",
  name: "الاسم",
  tow_policy: "سياسة السطحة",
  tow_scope: "نطاق السطحة",
  tow_excludes: "المستثنى من السطحة",
};

export const OP_LABELS = { insert: "إضافة", update: "تعديل", delete: "حذف" } as const;

/** صفحة السياسة في الموقع */
export const POLICY_PATHS: Readonly<Record<string, string>> = {
  privacy: "/privacy",
  warranty: "/warranty",
  returns: "/returns",
  shipping: "/shipping-policy",
};

export function policyPath(slug: string): string | null {
  return POLICY_PATHS[slug] ?? null;
}

/** اسم العنصر في السجل: السؤال أو القالب أو السياسة بدل مفتاحها التقني */
export function versionTitle(v: Pick<VersionView, "table" | "key" | "before" | "after">): string {
  const row = v.after ?? v.before;
  const pick = (field: string) => (typeof row?.[field] === "string" ? (row[field] as string) : null);
  if (v.table === "faq") return pick("q") ?? v.key;
  if (v.table === "policies") return pick("title") ?? v.key;
  if (v.table === "message_templates") return pick("name") ?? v.key;
  return "نصوص السطحة";
}

/** «تعديل: السؤال، الجواب» */
export function versionSummary(v: Pick<VersionView, "op" | "changed">): string {
  if (v.op === "insert") return OP_LABELS.insert;
  if (v.op === "delete") return OP_LABELS.delete;
  const fields = v.changed.map((f) => FIELD_LABELS[f] ?? f);
  return fields.length > 0 ? `${OP_LABELS.update}: ${fields.join("، ")}` : OP_LABELS.update;
}

/** يقص النص الطويل لسطر واحد */
export function clip(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** هل الاسترجاع ممكن لهذا التسجيل: كل جداول السجل ما عدا إضافة غير الأسئلة */
export function isRestorable(v: Pick<VersionView, "table" | "op">): boolean {
  return v.table === "faq" || v.op !== "insert";
}
