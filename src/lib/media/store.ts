import "server-only";
/**
 * حفظ الصورة بعد تنظيفها (برومت v3.0 §3: حاويات خاصة بروابط موقّعة): في Supabase تُرفع إلى حاويتها
 * الخاصة بجلسة صاحبها (سياسات storage.objects: العميل في مجلد باسم معرّفه)، ثم صف في media بجلسته
 * (سياسة media_insert). في القاعدة المحلية الصف نفسه في media، والملف في ذاكرة العملية للمعاينة
 * (القاعدة المحلية كلها في الذاكرة وتُمسح مع إعادة التشغيل).
 *
 * mediaUrl(): رابط عرض مؤقت لمن يرى الصف (صاحبه أو موظف): رابط موقّع لعشر دقائق في Supabase، ورابط
 * data محلياً.
 */
import { dbDriver } from "@/lib/db/driver";
import { DbError, eq, type Executor } from "@/lib/db/exec/types";
import { serverClient } from "@/lib/db/supabase/clients";
import type { MediaRow } from "@/lib/db/types";
import { bucketFor, extensionFor, type MediaKind, type MediaType } from "./types";

interface LocalBlob {
  bytes: Uint8Array;
  type: MediaType;
}

const LOCAL_KEY = Symbol.for("td.local-media");

function localBlobs(): Map<string, LocalBlob> {
  const g = globalThis as unknown as Record<symbol, Map<string, LocalBlob> | undefined>;
  g[LOCAL_KEY] ??= new Map();
  return g[LOCAL_KEY];
}

/** بايتات صورة محفوظة في ذاكرة القاعدة المحلية، أو undefined */
export function localMediaBlob(id: string): LocalBlob | undefined {
  return localBlobs().get(id);
}

export interface StoreMediaInput {
  /** بجلسة الرافع نفسه: RLS تقرر */
  db: Executor;
  uploaderId: string;
  kind: MediaKind;
  alt: string;
  bytes: Uint8Array;
  type: MediaType;
  width: number;
  height: number;
}

/** يرفع الملف ويكتب صفه، ويرجع الصف. فشل الصف بعد الرفع يحذف الملف */
export async function storeMedia(input: StoreMediaInput): Promise<MediaRow> {
  const id = crypto.randomUUID();
  const bucket = bucketFor(input.kind);
  const path = `${input.uploaderId}/${input.kind}/${id}.${extensionFor(input.type)}`;
  const row: Partial<MediaRow> = {
    id,
    bucket,
    path,
    alt: input.alt,
    width: input.width,
    height: input.height,
    bytes: input.bytes.length,
    kind: input.kind,
    uploaded_by: input.uploaderId,
  };

  if (dbDriver() !== "supabase") {
    const [saved] = await input.db.insert("media", row);
    localBlobs().set(saved.id, { bytes: input.bytes, type: input.type });
    return saved;
  }

  const storage = (await serverClient()).storage.from(bucket);
  const { error } = await storage.upload(path, input.bytes, { contentType: input.type, upsert: false, cacheControl: "3600" });
  if (error) throw new DbError("upload_failed", "STORAGE", error.message);
  try {
    const [saved] = await input.db.insert("media", row);
    return saved;
  } catch (insertError) {
    await storage.remove([path]).catch(() => undefined);
    throw insertError;
  }
}

/** رابط عرض مؤقت للصورة لمن يرى صفها (صاحبها أو موظف)، أو null */
export async function mediaUrl(db: Executor, id: string, expiresInSeconds = 600): Promise<string | null> {
  const row = await db.selectOne("media", { columns: ["id", "bucket", "path"], filters: [eq("id", id)] });
  if (!row) return null;
  if (dbDriver() !== "supabase") {
    const blob = localBlobs().get(row.id);
    return blob ? `data:${blob.type};base64,${Buffer.from(blob.bytes).toString("base64")}` : null;
  }
  const { data } = await (await serverClient()).storage.from(row.bucket).createSignedUrl(row.path, expiresInSeconds);
  return data?.signedUrl ?? null;
}
