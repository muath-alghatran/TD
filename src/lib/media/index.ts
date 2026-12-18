/**
 * الصور التي يرفعها العميل والموظف (للمتصفح): uploadMedia وتجهيز الصورة وأنواعها. الحفظ في الخادم
 * ورابط العرض المؤقت في ./store (server-only)، وحذف البيانات المخفية في ./metadata.
 */
export { uploadMedia, uploadPreparedImage, type UploadOptions } from "./upload";
export { MediaError, prepareImage, type CropBand, type PreparedImage, type PrepareOptions } from "./image";
export {
  CUSTOMER_MEDIA_KINDS,
  MAX_IMAGE_SIDE,
  MAX_UPLOAD_BYTES,
  MEDIA_MESSAGES,
  isCustomerMediaKind,
  type CustomerMediaKind,
  type MediaKind,
  type MediaType,
  type UploadMediaResult,
} from "./types";
