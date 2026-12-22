import "server-only";
/**
 * عرض وسائط الكتالوج للعموم (/media/<id>): صور الأجيال وأطقم المفاتيح وغيرها التي يرفعها المحتوى. الحاوية
 * catalog خاصة بلا رابط عام، فالمسار يقرأ صف media بمفتاح الخدمة ويحوّل إلى رابط موقّع قصير. القاعدة
 * الوحيدة: حاوية catalog فقط. حاويات customer وshipping وleader (وثائق العملاء وصور الشحن وفواتير الموردين)
 * لا تُخدم من هنا أبداً، وتعود 404 كأن الصورة غير موجودة فلا يُعرف وجودها.
 */
import { dbDriver } from "@/lib/db/driver";
import { eq, serviceExecutor, type Executor } from "@/lib/db/exec";
import { adminClient } from "@/lib/db/supabase/clients";
import { localMediaBlob } from "./store";
import { PUBLIC_MEDIA_BUCKET, isMediaId } from "./public-rule";

/** عمر الرابط الموقّع: أطول بقليل من تخزين التحويل (public-rule: PUBLIC_MEDIA_CACHE_SECONDS) */
const SIGNED_SECONDS = 300;

export type PublicMedia = { kind: "redirect"; url: string } | { kind: "bytes"; bytes: Uint8Array; type: string };

export interface PublicMediaDeps {
  db: Executor;
  driver: "supabase" | "local";
  /** رابط موقّع لمسار في حاوية */
  sign: (bucket: string, path: string) => Promise<string | null>;
  localBlob: (id: string) => { bytes: Uint8Array; type: string } | undefined;
}

/** يحلّ صورة عامة، أو null إن لم توجد أو كانت في حاوية غير catalog */
export async function resolvePublicMedia(id: string, deps: PublicMediaDeps): Promise<PublicMedia | null> {
  if (!isMediaId(id)) return null;
  const row = await deps.db.selectOne("media", { columns: ["id", "bucket", "path"], filters: [eq("id", id)] });
  if (!row || row.bucket !== PUBLIC_MEDIA_BUCKET) return null;
  if (deps.driver !== "supabase") {
    const blob = deps.localBlob(row.id);
    return blob ? { kind: "bytes", bytes: blob.bytes, type: blob.type } : null;
  }
  const url = await deps.sign(row.bucket, row.path);
  return url ? { kind: "redirect", url } : null;
}

/** التبعيات الحقيقية: مفتاح الخدمة، وتوقيع Supabase Storage، وذاكرة القاعدة المحلية */
export function defaultPublicMediaDeps(): PublicMediaDeps {
  return {
    db: serviceExecutor(),
    driver: dbDriver() === "supabase" ? "supabase" : "local",
    sign: async (bucket, path) => {
      const { data } = await adminClient().storage.from(bucket).createSignedUrl(path, SIGNED_SECONDS);
      return data?.signedUrl ?? null;
    },
    localBlob: localMediaBlob,
  };
}
