/**
 * uploadMedia(): واجهة الرفع الواحدة في المتصفح لكل صورة يرفعها العميل أو الموظف — الاستمارة في إتمام
 * الطلب، وصورة التقييم، وصور الإرجاع والتلف، وصور الكرتون. تجهّز الصورة (قص وإعادة رسم وضغط، فتسقط
 * بيانات EXIF ومنها الموقع) ثم ترفعها بـ Server Action إلى حاويتها الخاصة، وترجع معرّف صف media.
 *
 * مثال: const res = await uploadMedia(file, { kind: "review", alt: "صورة القطعة بعد التركيب" });
 *       if (res.ok) submitReview({ photo_media_id: res.id });
 */
import { uploadMediaAction } from "./actions";
import { MediaError, prepareImage, type CropBand, type PreparedImage } from "./image";
import { extensionFor, MEDIA_MESSAGES, type MediaKind, type UploadMediaResult } from "./types";

export interface UploadOptions {
  kind: MediaKind;
  /** وصف قصير للصورة (إلزامي في media.alt) */
  alt: string;
  /** شريط من ارتفاع الصورة يُرفع وحده (صورة الاستمارة على سطر رقم الهيكل) */
  crop?: CropBand | null;
  maxSide?: number;
}

/** يرفع صورة جُهّزت من قبل (بعد معاينة القص مثلاً) */
export async function uploadPreparedImage(prepared: PreparedImage, options: Pick<UploadOptions, "kind" | "alt">): Promise<UploadMediaResult> {
  const form = new FormData();
  form.set("file", prepared.blob, `image.${extensionFor(prepared.type)}`);
  form.set("kind", options.kind);
  form.set("alt", options.alt);
  try {
    return await uploadMediaAction(form);
  } catch {
    return { ok: false, error: MEDIA_MESSAGES.failed };
  }
}

/** يجهّز الصورة ويرفعها، ويرجع { ok, id } أو { ok: false, error } برسالة للعميل */
export async function uploadMedia(file: Blob, options: UploadOptions): Promise<UploadMediaResult> {
  let prepared: PreparedImage;
  try {
    prepared = await prepareImage(file, { crop: options.crop, maxSide: options.maxSide });
  } catch (error) {
    return { ok: false, error: error instanceof MediaError ? error.message : MEDIA_MESSAGES.decode };
  }
  return uploadPreparedImage(prepared, options);
}
