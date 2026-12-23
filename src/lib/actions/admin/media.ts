"use server";
/**
 * Server Actions مكتبة الصور (برومت v3.0 §5.6): الرفع بـsrc/lib/media (يضغط المتصفح الصورة بإعادة رسم تحذف
 * EXIF، ويعيد الخادم تنظيفها)، والنص البديل إلزامي في كل مرحلة، والاستبدال في مكان الصورة، والحذف للقائد.
 * الصلاحية edit_content أو edit_catalog (مثل سياسة حاوية catalog). الترتيب: تحقق zod، ثم الجلسة، ثم الكتابة،
 * ثم revalidateContent (الصفحات تعرض الصور بروابط موقّعة قصيرة العمر فتحدّثها حين تتبدل).
 */
import { unstable_rethrow } from "next/navigation";
import { deleteImage, listLibrary, loadLibraryImage, replaceImage, updateAlt, type LibraryImage, type LibraryPage } from "@/lib/db/admin/media";
import { TAGS } from "@/lib/data/tags";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { revalidateContent } from "@/lib/db/revalidate";
import { DbError } from "@/lib/db/exec/types";
import { requireLeader, requireStaff, type StaffContext } from "@/lib/db/session";
import { uploadMediaAction } from "@/lib/media/actions";
import { imageSize, sniffImage, stripImageMetadata } from "@/lib/media/metadata";
import { MAX_UPLOAD_BYTES, MEDIA_MESSAGES, type UploadMediaResult } from "@/lib/media/types";
import {
  deleteMediaSchema,
  firstContentIssue,
  libraryKindSchema,
  mediaAltSchema,
  mediaIdSchema,
  mediaQuerySchema,
  updateMediaAltSchema,
} from "@/lib/validation/admin/content";
import type { z } from "zod";

export interface MediaActionFailure {
  ok: false;
  error: string;
  code: string;
  field?: string | null;
}
export type MediaActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | MediaActionFailure;

function invalid(error: z.ZodError): MediaActionFailure {
  const issue = firstContentIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): MediaActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (!["42501", "PT401", "PT404", "22023"].includes(e.code)) console.error(`[admin:media] ${scope}`, e.code, String(e.dbMessage));
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

/** موظف بصلاحية المحتوى أو الكتالوج (لهما معاً سياسة حاوية catalog) */
async function requireLibrary(): Promise<StaffContext> {
  const ctx = await requireStaff(undefined, { onFail: "throw" });
  const perms = ctx.staff.permissions as readonly string[];
  if (!perms.includes("edit_content") && !perms.includes("edit_catalog")) {
    throw new DbError("forbidden", "42501", "edit_content");
  }
  return ctx;
}

async function refreshSite(): Promise<void> {
  try {
    await revalidateContent([TAGS.content, TAGS.vehicles, TAGS.keys]);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[admin:media] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
  }
}

/** قائمة الصور بالبحث في النص البديل ونوع الصورة وصفحاتها */
export async function listLibraryAction(input: unknown): Promise<MediaActionResult<{ page: LibraryPage }>> {
  const parsed = mediaQuerySchema.safeParse(input ?? {});
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLibrary();
    return { ok: true, page: await listLibrary(db, parsed.data) };
  } catch (error) {
    return failure("list", error);
  }
}

/**
 * رفع صورة جديدة (الحقول: file وkind وalt). النص البديل ونوع المكتبة يُفحصان هنا قبل الرفع، ثم يتولى
 * uploadMediaAction فحص الصيغة وحذف البيانات المخفية والحفظ في حاوية catalog الخاصة.
 */
export async function uploadLibraryImageAction(form: FormData): Promise<MediaActionResult<{ id: string; image: LibraryImage | null }>> {
  const alt = mediaAltSchema.safeParse(form.get("alt") ?? "");
  if (!alt.success) return invalid(alt.error);
  const kind = libraryKindSchema.safeParse(form.get("kind"));
  if (!kind.success) return invalid(kind.error);
  try {
    const { db } = await requireLibrary();
    form.set("alt", alt.data);
    form.set("kind", kind.data);
    const res: UploadMediaResult = await uploadMediaAction(form);
    if (!res.ok) return { ok: false, error: res.error, code: "upload_failed" };
    await refreshSite();
    const row = await loadLibraryImage(db, res.id);
    const page = row ? await listLibrary(db, { q: "", kind: "all", page: 1 }) : null;
    return { ok: true, id: res.id, image: page?.rows.find((r) => r.id === res.id) ?? null };
  } catch (error) {
    return failure("upload", error);
  }
}

/** استبدال ملف صورة موجودة (الحقول: id وfile، وalt اختياري) في مكانها: نفس المعرّف والمسار */
export async function replaceLibraryImageAction(form: FormData): Promise<MediaActionResult<{ image: LibraryImage | null }>> {
  const id = mediaIdSchema.safeParse(form.get("id"));
  if (!id.success) return invalid(id.error);
  const altRaw = form.get("alt");
  const alt = typeof altRaw === "string" && altRaw.trim() ? mediaAltSchema.safeParse(altRaw) : null;
  if (alt && !alt.success) return invalid(alt.error);
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) return { ok: false, error: MEDIA_MESSAGES.empty, code: "empty" };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: MEDIA_MESSAGES.size, code: "size" };
  try {
    const { db } = await requireLibrary();
    const row = await loadLibraryImage(db, id.data);
    if (!row) return { ok: false, error: dbErrorText({ message: "not_found", code: "PT404" }), code: "not_found" };
    const raw = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(raw);
    if (!type) return { ok: false, error: MEDIA_MESSAGES.type, code: "type" };
    const bytes = stripImageMetadata(raw, type);
    const size = imageSize(bytes, type);
    if (!size || size.width < 1 || size.height < 1) return { ok: false, error: MEDIA_MESSAGES.decode, code: "decode" };
    await replaceImage(db, { row, bytes, type, width: size.width, height: size.height, alt: alt?.success ? alt.data : undefined });
    await refreshSite();
    const page = await listLibrary(db, { q: "", kind: "all", page: 1 });
    return { ok: true, image: page.rows.find((r) => r.id === id.data) ?? null };
  } catch (error) {
    return failure("replace", error);
  }
}

export async function updateMediaAltAction(input: unknown): Promise<MediaActionResult<{ alt: string }>> {
  const parsed = updateMediaAltSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLibrary();
    const row = await updateAlt(db, parsed.data.id, parsed.data.alt);
    await refreshSite();
    return { ok: true, alt: row.alt };
  } catch (error) {
    return failure("alt", error);
  }
}

/** حذف الصورة: للقائد وحده (سياسة media_delete وحاوية catalog). الصفحات التي تستعملها تفقدها */
export async function deleteMediaAction(input: unknown): Promise<MediaActionResult> {
  const parsed = deleteMediaSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const row = await loadLibraryImage(db, parsed.data.id);
    if (!row) return { ok: false, error: dbErrorText({ message: "not_found", code: "PT404" }), code: "not_found" };
    await deleteImage(db, row);
    await refreshSite();
    return { ok: true };
  } catch (error) {
    return failure("delete", error);
  }
}
