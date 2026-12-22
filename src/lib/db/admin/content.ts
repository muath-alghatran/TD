import "server-only";
/**
 * قراءات وكتابات شاشات المحتوى في لوحة التحكم (برومت v3.0 §5.6) بجلسة الموظف: الأسئلة الشائعة، ونصوص
 * السطحة (أعمدة site الثلاثة)، وقوالب الرسائل، والسياسات، وسجل النسخ. الكتابة مباشرة على الجداول:
 * سياسات RLS (edit_content) تقرر، ومحفّز policies_guard يرجع السياسة المعدّلة «مسودة» بنسخة جديدة ويحصر
 * الاعتماد بالقائد، ومحفّز track_content_change يسجل النسخة السابقة في content_versions وسجل النشاط.
 * هذا الملف يرجع الوسوم التي تلزم تحديثها في الموقع (contentTagsFor) والـServer Action تنفذها.
 */
import type { DataTag } from "@/lib/data/tags";
import { contentTagsFor, type ContentTable } from "../content/tables";
import { DbError, eq, inList, type Executor } from "../exec/types";
import type { ContentVersionsRow, FaqRow, Json, MessageTemplatesRow, PoliciesRow, SiteRow } from "../types";
import type { TowTexts } from "@/lib/validation/admin/content";

export type { FaqRow, MessageTemplatesRow, PoliciesRow };

/** جداول المحتوى التي يستعيدها هذا القسم من content_versions (جداول الكتالوج لقسمها) */
export const RESTORABLE_TABLES = ["faq", "policies", "message_templates", "site"] as const satisfies readonly ContentTable[];
export type RestorableTable = (typeof RESTORABLE_TABLES)[number];

export interface Written {
  tags: DataTag[];
}

/* ───────────── الأسئلة الشائعة ───────────── */

export async function loadFaq(db: Executor): Promise<FaqRow[]> {
  return db.select("faq", { order: [{ column: "sort" }, { column: "id" }] });
}

/** معرّف سؤال جديد: faq- وحروف عشوائية قصيرة (لا يعتمد على نص السؤال العربي) */
export function newFaqId(): string {
  return `faq-${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

export async function createFaq(db: Executor, input: { scopes: string[]; q: string; a: string }): Promise<FaqRow & Written> {
  const rows = await db.select("faq", { columns: ["sort"], order: [{ column: "sort", ascending: false }], limit: 1 });
  const sort = (rows[0]?.sort ?? 0) + 1;
  const [row] = await db.insert("faq", { id: newFaqId(), scopes: input.scopes, q: input.q, a: input.a, sort });
  return { ...row, tags: contentTagsFor(["faq"]) };
}

export async function saveFaq(db: Executor, input: { id: string; scopes: string[]; q: string; a: string }): Promise<FaqRow & Written> {
  const rows = await db.update("faq", { scopes: input.scopes, q: input.q, a: input.a }, [eq("id", input.id)]);
  if (rows.length === 0) throw new DbError("not_found", "PT404");
  return { ...rows[0], tags: contentTagsFor(["faq"]) };
}

export async function deleteFaq(db: Executor, id: string): Promise<Written> {
  const count = await db.delete("faq", [eq("id", id)]);
  if (count === 0) throw new DbError("not_found", "PT404");
  return { tags: contentTagsFor(["faq"]) };
}

/** ترتيب جديد: sort = موضع المعرّف في القائمة (من 1). المعرّفات كلها موجودة وإلا يُرفض */
export async function reorderFaq(db: Executor, ids: readonly string[]): Promise<Written> {
  const existing = await db.select("faq", { columns: ["id", "sort"], filters: [inList("id", ids)] });
  if (existing.length !== ids.length) throw new DbError("not_found", "PT404");
  const current = new Map(existing.map((f) => [f.id, f.sort]));
  // يكتب ما تغيّر ترتيبه فقط، فلا يمتلئ السجل بنسخ لأسئلة لم تتحرك
  for (let i = 0; i < ids.length; i += 1) {
    if (current.get(ids[i]) !== i + 1) await db.update("faq", { sort: i + 1 }, [eq("id", ids[i])]);
  }
  return { tags: contentTagsFor(["faq"]) };
}

/* ───────────── نصوص السطحة ───────────── */

export type TowRow = Pick<SiteRow, "tow_policy" | "tow_scope" | "tow_excludes" | "updated_at">;

export async function loadTow(db: Executor): Promise<TowRow | null> {
  return db.selectOne("site", { columns: ["tow_policy", "tow_scope", "tow_excludes", "updated_at"], filters: [eq("id", 1)] });
}

export async function saveTow(db: Executor, input: TowTexts): Promise<TowRow & Written> {
  const rows = await db.update("site", { tow_policy: input.tow_policy, tow_scope: input.tow_scope, tow_excludes: input.tow_excludes }, [eq("id", 1)]);
  if (rows.length === 0) throw new DbError("forbidden", "42501");
  const [row] = rows;
  return { tow_policy: row.tow_policy, tow_scope: row.tow_scope, tow_excludes: row.tow_excludes, updated_at: row.updated_at, tags: contentTagsFor(["site"]) };
}

/* ───────────── قوالب الرسائل ───────────── */

export async function loadTemplates(db: Executor): Promise<MessageTemplatesRow[]> {
  return db.select("message_templates", { order: [{ column: "sort" }, { column: "key" }] });
}

export async function saveTemplate(db: Executor, input: { key: string; name: string; body: string }): Promise<MessageTemplatesRow & Written> {
  const rows = await db.update("message_templates", { name: input.name, body: input.body }, [eq("key", input.key)]);
  if (rows.length === 0) throw new DbError("not_found", "PT404");
  return { ...rows[0], tags: contentTagsFor(["message_templates"]) };
}

/* ───────────── السياسات ───────────── */

export async function loadPolicies(db: Executor): Promise<PoliciesRow[]> {
  return db.select("policies", { order: [{ column: "slug" }] });
}

/** يحفظ المسودة. تغيّر العنوان أو النص يرفع النسخة ويرجع المعتمدة «مسودة» في القاعدة نفسها */
export async function savePolicy(db: Executor, input: { slug: string; title: string; body: string | null }): Promise<PoliciesRow & Written> {
  const rows = await db.update("policies", { title: input.title, body: input.body }, [eq("slug", input.slug)]);
  if (rows.length === 0) throw new DbError("not_found", "PT404");
  return { ...rows[0], tags: contentTagsFor(["policies"]) };
}

/**
 * اعتماد القائد (الحارس policies_guard يرفض غيره). يُعتمد النسخة التي رآها القائد: لو تغيّرت بعدها
 * (version_changed) أو بلا نص (empty) أو معتمدة أصلاً يرفض.
 */
export async function approvePolicy(db: Executor, input: { slug: string; version: number }): Promise<PoliciesRow & Written> {
  const current = await db.selectOne("policies", { filters: [eq("slug", input.slug)] });
  if (!current) throw new DbError("not_found", "PT404");
  if (current.version !== input.version) throw new DbError("version_changed", "22023");
  if (!current.body?.trim()) throw new DbError("policy_empty", "22023");
  if (current.status === "approved") return { ...current, tags: contentTagsFor(["policies"]) };
  const rows = await db.update("policies", { status: "approved" }, [eq("slug", input.slug), eq("version", input.version)]);
  if (rows.length === 0) throw new DbError("version_changed", "22023");
  return { ...rows[0], tags: contentTagsFor(["policies"]) };
}

/* ───────────── سجل النسخ والاسترجاع ───────────── */

export interface VersionView {
  id: number;
  table: RestorableTable;
  key: string;
  /** insert أو update أو delete */
  op: "insert" | "update" | "delete";
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  /** الحقول التي تغيّرت (بلا updated_at) */
  changed: string[];
  actor_id: string | null;
  actor_name: string | null;
  at: string;
}

function asRecord(value: Json | null): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** حقول كل جدول المهمة في المقارنة (بلا الأعمدة التي لا يغيّرها المحرر) */
const TRACKED: Record<RestorableTable, readonly string[]> = {
  faq: ["scopes", "q", "a", "sort"],
  policies: ["title", "body", "status", "version"],
  message_templates: ["name", "body", "sort"],
  site: ["tow_policy", "tow_scope", "tow_excludes"],
};

function toView(row: ContentVersionsRow, names: ReadonlyMap<string, string>): VersionView {
  const table = row.table_name as RestorableTable;
  const before = asRecord(row.before);
  const after = asRecord(row.after);
  const changed = TRACKED[table].filter((f) => JSON.stringify(before?.[f] ?? null) !== JSON.stringify(after?.[f] ?? null));
  return {
    id: row.id,
    table,
    key: row.row_key,
    op: !before ? "insert" : !after ? "delete" : "update",
    before,
    after,
    changed,
    actor_id: row.actor,
    actor_name: row.actor ? (names.get(row.actor) ?? null) : null,
    at: row.at,
  };
}

export const VERSIONS_PAGE_SIZE = 40;

export async function loadVersions(
  db: Executor,
  options: { table?: RestorableTable | null; key?: string | null; limit?: number } = {},
): Promise<VersionView[]> {
  const filters = options.table ? [eq("table_name", options.table)] : [inList("table_name", RESTORABLE_TABLES)];
  if (options.key) filters.push(eq("row_key", options.key));
  const rows = await db.select("content_versions", { filters, order: [{ column: "id", ascending: false }], limit: options.limit ?? VERSIONS_PAGE_SIZE });
  const ids = [...new Set(rows.map((r) => r.actor).filter((a): a is string => !!a))];
  const staff = ids.length ? await db.select("staff", { columns: ["id", "display_name"], filters: [inList("id", ids)] }) : [];
  const names = new Map(staff.map((s) => [s.id, s.display_name]));
  return rows.map((r) => toView(r, names));
}

/**
 * يرجّع الصف إلى حاله قبل التعديل المسجّل. إضافة سابقة ترجع بحذف السؤال (الأسئلة وحدها)، وحذف يرجع بإعادة
 * إدخاله، وتعديل يرجع بقيم ما قبله. السياسة ترجع بعنوانها ونصها فقط: تصير مسودة بنسخة جديدة ولا يرجع
 * اعتمادها. الاسترجاع نفسه تعديل جديد يُسجَّل في النسخ فيمكن التراجع عنه.
 */
export async function restoreVersion(db: Executor, versionId: number): Promise<{ table: RestorableTable; key: string; deleted: boolean } & Written> {
  const row = await db.selectOne("content_versions", { filters: [eq("id", versionId), inList("table_name", RESTORABLE_TABLES)] });
  if (!row) throw new DbError("not_found", "PT404");
  const table = row.table_name as RestorableTable;
  const before = asRecord(row.before);
  const tags = contentTagsFor([table]);

  if (table === "faq") {
    if (!before) {
      await db.delete("faq", [eq("id", row.row_key)]);
      return { table, key: row.row_key, deleted: true, tags };
    }
    await db.upsert(
      "faq",
      [{ id: row.row_key, scopes: before.scopes as string[], q: String(before.q), a: String(before.a), sort: Number(before.sort ?? 0) }],
      "id",
    );
    return { table, key: row.row_key, deleted: false, tags };
  }
  if (!before) throw new DbError("not_restorable", "22023");
  if (table === "policies") {
    const rows = await db.update("policies", { title: String(before.title), body: (before.body as string | null) ?? null }, [eq("slug", row.row_key)]);
    if (rows.length === 0) throw new DbError("not_found", "PT404");
  } else if (table === "message_templates") {
    const rows = await db.update("message_templates", { name: String(before.name), body: String(before.body) }, [eq("key", row.row_key)]);
    if (rows.length === 0) throw new DbError("not_found", "PT404");
  } else {
    const rows = await db.update(
      "site",
      { tow_policy: String(before.tow_policy), tow_scope: String(before.tow_scope), tow_excludes: String(before.tow_excludes) },
      [eq("id", 1)],
    );
    if (rows.length === 0) throw new DbError("forbidden", "42501");
  }
  return { table, key: row.row_key, deleted: false, tags };
}
