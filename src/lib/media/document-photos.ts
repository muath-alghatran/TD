import "server-only";
/**
 * صور الكشفية في وثيقة الصيانة العامة (/verify/<رمز>/photo/<قبل|بعد>). الحاوية خاصة، فالمسار لا يقبل
 * معرّف صورة من الزائر: يمرّ الرمز على token_document_photos (security definer) فترجع صور تلك الوثيقة وحدها،
 * ثم رابط موقّع قصير المدة من الخادم (Supabase)، أو بايتات جدول media محلياً. أي رمز أو مفتاح غير ذلك: null.
 */
import { dbDriver } from "@/lib/db/driver";
import { publicExecutor } from "@/lib/db/exec";
import { adminClient } from "@/lib/db/supabase/clients";
import type { TokenDocumentPhoto } from "@/lib/db/types";
import { localMediaBlob } from "./store";
import type { PublicMedia } from "./public";

/** أقصر من عمر تخزين الاستجابة في المتصفح: الرابط يُستعمل فور التحويل */
const SIGNED_SECONDS = 120;

export const DOCUMENT_PHOTO_KEYS = ["before", "after"] as const;
export type DocumentPhotoKey = (typeof DOCUMENT_PHOTO_KEYS)[number];

export function isDocumentPhotoKey(value: string): value is DocumentPhotoKey {
  return (DOCUMENT_PHOTO_KEYS as readonly string[]).includes(value);
}

export interface DocumentPhotoDeps {
  photos: (token: string) => Promise<TokenDocumentPhoto[]>;
  driver: "supabase" | "local";
  sign: (bucket: string, path: string) => Promise<string | null>;
  localBlob: (id: string) => { bytes: Uint8Array; type: string } | undefined;
}

export async function resolveDocumentPhoto(token: string, key: string, deps: DocumentPhotoDeps): Promise<PublicMedia | null> {
  if (!isDocumentPhotoKey(key)) return null;
  const photo = (await deps.photos(token)).find((p) => p.key === key);
  if (!photo) return null;
  if (deps.driver !== "supabase") {
    const blob = deps.localBlob(photo.id);
    return blob ? { kind: "bytes", bytes: blob.bytes, type: blob.type } : null;
  }
  const url = await deps.sign(photo.bucket, photo.path);
  return url ? { kind: "redirect", url } : null;
}

export function defaultDocumentPhotoDeps(): DocumentPhotoDeps {
  return {
    photos: async (token) => (await publicExecutor().rpc("token_document_photos", { p_token: token })) ?? [],
    driver: dbDriver() === "supabase" ? "supabase" : "local",
    sign: async (bucket, path) => {
      const { data } = await adminClient().storage.from(bucket).createSignedUrl(path, SIGNED_SECONDS);
      return data?.signedUrl ?? null;
    },
    localBlob: localMediaBlob,
  };
}

/** رابط صورة الوثيقة في الصفحة العامة */
export function documentPhotoPath(token: string, key: DocumentPhotoKey): string {
  return `/verify/${encodeURIComponent(token)}/photo/${key}`;
}
