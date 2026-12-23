"use server";
/**
 * Server Actions قسم الكتالوج (برومت v3.0 §5.6، بصلاحية edit_catalog بلا أسعار). الترتيب في كل نداء (خطة
 * v3.0 §8): تحقق zod أولاً (مواصفة المورد في src/lib/validation/admin/catalog.ts)، ثم الجلسة والصلاحية في
 * الخادم (requireStaff("edit_catalog") تتحقق من التطبيق والصلاحية)، ثم الكتابة بجلسة الموظف نفسه: RLS تمنع
 * من بلا الصلاحية، ومحفّز القاعدة يسجّل كل تعديل في content_versions بنسخته السابقة. الاسترجاع بدالة القاعدة
 * restore_catalog_version. بعد كل كتابة revalidateContent بوسوم الجدول (contentTagsFor) فيتحدث الموقع خلال
 * ثوانٍ. كل نداء يرجع معرّف نسخة التراجع (version) ليعرض الزر «تراجع». الأخطاء نصوص عربية من dbErrorText.
 */
import { unstable_rethrow } from "next/navigation";
import type { DataTag } from "@/lib/data/tags";
import { loadRowVersions } from "@/lib/db/admin/catalog";
import { contentTagsFor, isContentTable, type ContentTable } from "@/lib/db/content/tables";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { eq } from "@/lib/db/exec/types";
import { revalidateContent } from "@/lib/db/revalidate";
import { requireStaff } from "@/lib/db/session";
import type { TableName } from "@/lib/db/types";
import {
  CATALOG_MESSAGES,
  deleteCatalogSchema,
  fieldOf,
  firstCatalogIssue,
  resourceByKey,
  resourceByTable,
  resourceSchema,
  restoreCatalogSchema,
  saveCatalogSchema,
  type ResourceDef,
} from "@/lib/validation/admin/catalog";

export interface CatalogActionFailure {
  ok: false;
  /** نص عربي يُعرض كما هو */
  error: string;
  /** رسالة القاعدة الثابتة أو invalid_entry */
  code: string;
  /** الحقل الذي فيه الخطأ إن عُرف */
  field?: string | null;
}

export type CatalogActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | CatalogActionFailure;

function invalid(error: import("zod").ZodError): CatalogActionFailure {
  const issue = firstCatalogIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): CatalogActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  // RESTRICT على الحذف (23001) كالمفتاح الأجنبي: الصف مرتبط بغيره
  if (e.code === "23001") return { ok: false, error: dbErrorText({ message: "fk", code: "23503" }), code: "23503" };
  // المنع والقيم الخاطئة متوقعة، وغيرها عيب يُسجَّل (بلا قيم)
  if (!["42501", "22023", "23505", "23503", "23514", "PT401", "PT404", "P0002"].includes(e.code)) {
    console.error(`[admin:catalog] ${scope}`, e.code, String(e.dbMessage));
  }
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

async function refreshSite(table: string): Promise<void> {
  if (!isContentTable(table)) return;
  const tags: DataTag[] = contentTagsFor([table as ContentTable]);
  try {
    await revalidateContent(tags);
  } catch (error) {
    unstable_rethrow(error);
    // الكتابة تمت: الموقع يتجدد خلال 60 ثانية حتى لو تعذّر التحديث الفوري
    console.error("[admin:catalog] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
  }
}

function unknownResource(): CatalogActionFailure {
  return { ok: false, error: CATALOG_MESSAGES.unknown_resource, code: "invalid_entry", field: null };
}

/** وجهة كلمة البحث لازم تكون نظاماً أو فئة موجودين (أو صفحة تبدأ بـ /، وتحققها zod) */
async function aliasTargetIssue(db: import("@/lib/db/exec/types").Executor, row: Record<string, unknown>): Promise<string | null> {
  const kind = row.target_kind;
  const target = typeof row.target === "string" ? row.target : "";
  if (kind === "system") return (await db.count("part_systems", [eq("key", target)])) === 0 ? "الوجهة: هذا النظام غير موجود" : null;
  if (kind === "category") return (await db.count("part_categories", [eq("key", target)])) === 0 ? "الوجهة: هذي الفئة غير موجودة" : null;
  return null;
}

export interface SavedCatalogRow {
  key: string;
  /** نسخة التراجع: آخر نسخة للصف بعد الحفظ، أو null */
  version: number | null;
}

async function lastVersionOf(db: import("@/lib/db/exec/types").Executor, resource: ResourceDef, key: string): Promise<number | null> {
  try {
    return (await loadRowVersions(db, resource, key, 1))[0]?.id ?? null;
  } catch {
    return null;
  }
}

/** إضافة صف أو تعديله */
export async function saveCatalogAction(input: unknown): Promise<CatalogActionResult<{ saved: SavedCatalogRow }>> {
  const envelope = saveCatalogSchema.safeParse(input);
  if (!envelope.success) return { ok: false, error: CATALOG_MESSAGES.invalid, code: "invalid_entry", field: null };
  const { resource: resourceKey, mode, key, values } = envelope.data;
  const resource = resourceByKey(resourceKey);
  if (!resource) return unknownResource();
  if (mode === "create" && !resource.canCreate) return unknownResource();
  if (mode === "update" && !key) return { ok: false, error: CATALOG_MESSAGES.invalid, code: "invalid_entry", field: null };

  const parsed = resourceSchema(resource, mode).safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const row = parsed.data as Record<string, unknown>;

  try {
    const { db } = await requireStaff("edit_catalog", { onFail: "throw" });
    if (resource.key === "aliases") {
      const merged = mode === "update" ? { ...row } : row;
      const issue = await aliasTargetIssue(db, merged);
      if (issue) return { ok: false, error: issue, code: "invalid_entry", field: "target" };
    }
    const table = resource.table as TableName;
    let savedKey: string;
    if (mode === "create") {
      await db.insert(table, row as never);
      savedKey = String(row[resource.pk]);
    } else {
      const pkField = fieldOf(resource, resource.pk);
      const where = eq(resource.pk, pkField?.kind === "int" ? Number(key) : key);
      // «بلا تغيير» لا يكتب نسخة (المحفّز يتجاهلها)، وغياب الصف ← not_found
      const updated = await db.update(table, row as never, [where]);
      if (updated.length === 0) return { ok: false, error: dbErrorText({ message: "not_found", code: "P0002" }), code: "not_found" };
      savedKey = key as string;
    }
    await refreshSite(resource.table);
    return { ok: true, saved: { key: savedKey, version: await lastVersionOf(db, resource, savedKey) } };
  } catch (error) {
    return failure(`save:${resource.table}`, error);
  }
}

/** حذف صف: المرتبط بغيره يمنعه القيد ويرجع نصه العربي */
export async function deleteCatalogAction(input: unknown): Promise<CatalogActionResult<{ version: number | null }>> {
  const parsed = deleteCatalogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: CATALOG_MESSAGES.invalid, code: "invalid_entry", field: null };
  const resource = resourceByKey(parsed.data.resource);
  if (!resource || !resource.canDelete) return unknownResource();
  try {
    const { db } = await requireStaff("edit_catalog", { onFail: "throw" });
    const pkField = fieldOf(resource, resource.pk);
    const removed = await db.delete(resource.table as TableName, [eq(resource.pk, pkField?.kind === "int" ? Number(parsed.data.key) : parsed.data.key)]);
    if (removed === 0) return { ok: false, error: dbErrorText({ message: "not_found", code: "P0002" }), code: "not_found" };
    await refreshSite(resource.table);
    return { ok: true, version: await lastVersionOf(db, resource, parsed.data.key) };
  } catch (error) {
    return failure(`delete:${resource.table}`, error);
  }
}

export interface RestoredCatalogVersion {
  op: "insert" | "update" | "delete";
  table_name: string;
  row_key: string;
  /** نسخة جديدة سجّلها الاسترجاع نفسه (للتراجع عنه) */
  version: number | null;
}

/** «استرجع هذه النسخة»: يعيد الصف إلى حاله قبل التعديل، ويسجَّل الاسترجاع نسخةً جديدة */
export async function restoreCatalogVersionAction(input: unknown): Promise<CatalogActionResult<{ restored: RestoredCatalogVersion }>> {
  const parsed = restoreCatalogSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_catalog", { onFail: "throw" });
    const result = await db.rpc("restore_catalog_version", { p_version: parsed.data.version });
    await refreshSite(result.table_name);
    const resource = resourceByTable(result.table_name);
    const version = resource ? await lastVersionOf(db, resource, result.row_key) : null;
    return { ok: true, restored: { ...result, version } };
  } catch (error) {
    return failure("restore_catalog_version", error);
  }
}
