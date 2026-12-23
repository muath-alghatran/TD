import "server-only";
/**
 * مكتبة الصور في لوحة التحكم (برومت v3.0 §5.6): قائمة صور المحتوى والكتالوج بالبحث في النص البديل، ورابط
 * عرض مؤقت لكل صورة، واستبدال الملف في مكانه (فلا ينكسر مكان استعمالها)، وتعديل النص البديل، والحذف
 * للقائد. تُعرض أنواع المكتبة فقط (LIBRARY_KINDS): صور العملاء والشحن وفواتير الموردين لا تظهر هنا.
 * الرفع الجديد في src/lib/actions/admin/media.ts عبر src/lib/media. حاوية المكتبة catalog (خاصة)،
 * والعرض بروابط موقّعة قصيرة العمر. في القاعدة المحلية الملف في ذاكرة العملية (مفتاح src/lib/media/store.ts).
 */
import { dbDriver } from "@/lib/db/driver";
import { DbError, eq, ilike, inList, type Executor, type Filter } from "@/lib/db/exec/types";
import { serverClient } from "@/lib/db/supabase/clients";
import type { MediaRow } from "@/lib/db/types";
import { mediaUrl } from "@/lib/media/store";
import { type MediaType } from "@/lib/media/types";
import { LIBRARY_KINDS, MEDIA_PAGE_SIZE, type MediaQuery } from "@/lib/validation/admin/content";

export interface LibraryImage {
  id: string;
  alt: string;
  kind: MediaRow["kind"];
  width: number | null;
  height: number | null;
  bytes: number | null;
  created_at: string;
  uploaded_by: string | null;
  uploader_name: string | null;
  /** رابط عرض مؤقت، أو null إن تعذّر */
  url: string | null;
}

export interface LibraryPage {
  rows: LibraryImage[];
  total: number;
  page: number;
  pageSize: number;
}

/** يهرّب % و_ و\ في نمط ilike ليُبحث عنها حرفياً */
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function libraryFilters(query: Pick<MediaQuery, "q" | "kind">): Filter[] {
  const filters: Filter[] = [inList("kind", query.kind === "all" ? LIBRARY_KINDS : [query.kind])];
  if (query.q) filters.push(ilike("alt", likePattern(query.q)));
  return filters;
}

const LOCAL_KEY = Symbol.for("td.local-media");

/** ذاكرة الصور المحلية التي ينشئها src/lib/media/store.ts (Symbol.for مشترك بين الملفين) */
function localBlobs(): Map<string, { bytes: Uint8Array; type: MediaType }> {
  const g = globalThis as unknown as Record<symbol, Map<string, { bytes: Uint8Array; type: MediaType }> | undefined>;
  g[LOCAL_KEY] ??= new Map();
  return g[LOCAL_KEY];
}

async function signedUrls(db: Executor, rows: readonly Pick<MediaRow, "id" | "bucket" | "path">[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (rows.length === 0) return out;
  if (dbDriver() !== "supabase") {
    await Promise.all(
      rows.map(async (r) => {
        const url = await mediaUrl(db, r.id);
        if (url) out.set(r.id, url);
      }),
    );
    return out;
  }
  const storage = (await serverClient()).storage;
  const byBucket = new Map<string, typeof rows[number][]>();
  for (const r of rows) byBucket.set(r.bucket, [...(byBucket.get(r.bucket) ?? []), r]);
  for (const [bucket, list] of byBucket) {
    const { data } = await storage.from(bucket).createSignedUrls(list.map((r) => r.path), 600);
    for (const item of data ?? []) {
      const row = list.find((r) => r.path === item.path);
      if (row && item.signedUrl) out.set(row.id, item.signedUrl);
    }
  }
  return out;
}

export async function listLibrary(db: Executor, query: MediaQuery): Promise<LibraryPage> {
  const filters = libraryFilters(query);
  const [total, rows] = await Promise.all([
    db.count("media", filters),
    db.select("media", {
      columns: ["id", "bucket", "path", "alt", "kind", "width", "height", "bytes", "created_at", "uploaded_by"],
      filters,
      order: [{ column: "created_at", ascending: false }, { column: "id" }],
      limit: MEDIA_PAGE_SIZE,
      offset: (query.page - 1) * MEDIA_PAGE_SIZE,
    }),
  ]);
  const uploaderIds = [...new Set(rows.map((r) => r.uploaded_by).filter((v): v is string => !!v))];
  const [urls, staff] = await Promise.all([
    signedUrls(db, rows),
    uploaderIds.length ? db.select("staff", { columns: ["id", "display_name"], filters: [inList("id", uploaderIds)] }) : Promise.resolve([]),
  ]);
  const names = new Map(staff.map((s) => [s.id, s.display_name]));
  return {
    total,
    page: query.page,
    pageSize: MEDIA_PAGE_SIZE,
    rows: rows.map((r) => ({
      id: r.id,
      alt: r.alt,
      kind: r.kind,
      width: r.width,
      height: r.height,
      bytes: r.bytes,
      created_at: r.created_at,
      uploaded_by: r.uploaded_by,
      uploader_name: r.uploaded_by ? (names.get(r.uploaded_by) ?? null) : null,
      url: urls.get(r.id) ?? null,
    })),
  };
}

/** صورة المكتبة بمعرّفها (أنواع المكتبة فقط) */
export async function loadLibraryImage(db: Executor, id: string): Promise<MediaRow | null> {
  const row = await db.selectOne("media", { filters: [eq("id", id), inList("kind", LIBRARY_KINDS)] });
  return row;
}

export async function updateAlt(db: Executor, id: string, alt: string): Promise<MediaRow> {
  const rows = await db.update("media", { alt }, [eq("id", id), inList("kind", LIBRARY_KINDS)]);
  if (rows.length === 0) throw new DbError("not_found", "PT404");
  return rows[0];
}

export interface ReplaceInput {
  row: MediaRow;
  bytes: Uint8Array;
  type: MediaType;
  width: number;
  height: number;
  alt?: string;
}

/**
 * يغيّر ملف الصورة في مكانه: نفس المعرّف والمسار فتبقى كل الصفحات التي تستعملها سليمة، ثم يحدّث الأبعاد
 * والحجز والنص البديل (التعديل المسموح للموظف بالـRLS). إن اختلفت صيغة الملف عن امتداد المسار يبقى
 * المسار كما هو ونوع المحتوى يُحدَّد عند الرفع.
 */
export async function replaceImage(db: Executor, input: ReplaceInput): Promise<MediaRow> {
  const { row } = input;
  if (dbDriver() === "supabase") {
    const { error } = await (await serverClient()).storage.from(row.bucket).upload(row.path, input.bytes, { contentType: input.type, upsert: true, cacheControl: "3600" });
    if (error) throw new DbError("upload_failed", "STORAGE", error.message);
  } else {
    localBlobs().set(row.id, { bytes: input.bytes, type: input.type });
  }
  const patch: Partial<MediaRow> = { width: input.width, height: input.height, bytes: input.bytes.length };
  if (input.alt) patch.alt = input.alt;
  const rows = await db.update("media", patch, [eq("id", row.id)]);
  if (rows.length === 0) throw new DbError("not_found", "PT404");
  return rows[0];
}

/** حذف القائد: الصف (RLS للقائد وحده) ثم الملف. فشل حذف الملف لا يعيد الصف، ويُسجَّل للتنظيف */
export async function deleteImage(db: Executor, row: MediaRow): Promise<void> {
  const count = await db.delete("media", [eq("id", row.id)]);
  if (count === 0) throw new DbError("forbidden", "42501");
  if (dbDriver() === "supabase") {
    const { error } = await (await serverClient()).storage.from(row.bucket).remove([row.path]);
    if (error) console.error("[admin:media] بقي ملف يتيم بعد حذف صفه", row.bucket, row.path);
  } else {
    localBlobs().delete(row.id);
  }
}

