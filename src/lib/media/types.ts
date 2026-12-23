/**
 * أنواع رفع الصور وثوابته (برومت v3.0 §3: حاويات خاصة بروابط موقّعة وضغط الصور قبل الرفع، والملحق ب
 * 5.6: حذف بيانات EXIF ومنها الموقع من كل صورة يرفعها العميل). آمن لمكوّنات العميل.
 */
import type { MediaKind } from "@/lib/db/types";

export type { MediaKind } from "@/lib/db/types";

/** ما يرفعه العميل بجلسته (سياسة media_insert): الاستمارة والتقييم والإرجاع والتلف */
export const CUSTOMER_MEDIA_KINDS = ["istimara", "review", "return", "damage"] as const satisfies readonly MediaKind[];
export type CustomerMediaKind = (typeof CUSTOMER_MEDIA_KINDS)[number];

/** كل الأنواع (للموظفين: صور الكرتون والكتالوج وفواتير الموردين …) */
export const MEDIA_KINDS = [
  "catalog",
  "vehicle",
  "key_set",
  "document_photo",
  "istimara",
  "review",
  "return",
  "damage",
  "package",
  "supplier_invoice",
  "receipt",
  "other",
] as const satisfies readonly MediaKind[];

export function isCustomerMediaKind(kind: string): kind is CustomerMediaKind {
  return (CUSTOMER_MEDIA_KINDS as readonly string[]).includes(kind);
}

/** صيغ الصورة بعد إعادة الرسم في المتصفح — غيرها يُرفض في الخادم */
export const MEDIA_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

/**
 * أقصى حجم للصورة المرفوعة: Server Action يقبل 1MB للطلب كله (next.config بلا bodySizeLimit)، فالصورة
 * تُضغط في المتصفح لما دون هذا الحد.
 */
export const MAX_UPLOAD_BYTES = 950_000;

/** أطول ضلع للصورة بعد الضغط */
export const MAX_IMAGE_SIDE = 1600;

/** حاوية كل نوع (supabase/migrations/20261216100900_realtime_storage.sql) */
export type MediaBucket = "customer" | "shipping" | "catalog" | "leader";

export function bucketFor(kind: MediaKind): MediaBucket {
  if (isCustomerMediaKind(kind)) return "customer";
  if (kind === "package" || kind === "receipt") return "shipping";
  if (kind === "supplier_invoice") return "leader";
  return "catalog";
}

/**
 * صلاحيات رفع كل نوع للموظف (أي واحدة تكفي)، مطابقة لسياسة media_insert وسياسات الحاويات: صور الكتالوج
 * والمحتوى لمن يحررهما، وصور الوثيقة لمن يعتمد أيضاً، وصور الشحن لمن يشحن، وفاتورة المورد للقائد وحده.
 */
export const STAFF_UPLOAD_PERMISSIONS: Readonly<Record<Exclude<MediaKind, CustomerMediaKind>, readonly string[]>> = {
  catalog: ["edit_catalog", "edit_content"],
  vehicle: ["edit_catalog", "edit_content"],
  key_set: ["edit_catalog", "edit_content"],
  other: ["edit_catalog", "edit_content"],
  document_photo: ["approve", "edit_catalog", "edit_content"],
  package: ["ship"],
  receipt: ["ship"],
  // costs صلاحية القائد وحده (غير قابلة للمنح)
  supplier_invoice: ["costs"],
};

/** هل يرفع صاحب هذه الصلاحيات هذا النوع؟ أنواع العميل الأربعة لكل صاحب جلسة (مجلده) */
export function mayUploadKind(kind: MediaKind, permissions: readonly string[]): boolean {
  if (isCustomerMediaKind(kind)) return true;
  return STAFF_UPLOAD_PERMISSIONS[kind].some((p) => permissions.includes(p));
}

/** الأنواع التي تُخدم للعموم من /media/<معرّف>: صور الكتالوج والمحتوى. صور وثائق الصيانة لا تُخدم من هناك أبداً */
export const PUBLIC_MEDIA_KINDS = ["catalog", "vehicle", "key_set", "other"] as const satisfies readonly MediaKind[];

export function extensionFor(type: MediaType): string {
  return type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg";
}

export type UploadMediaResult =
  | { ok: true; id: string; width: number; height: number; bytes: number; type: MediaType }
  | { ok: false; error: string };

export const MEDIA_MESSAGES = {
  login: "سجّل دخولك عشان ترفع الصورة",
  type: "الملف لازم يكون صورة (JPG أو PNG أو WebP)",
  size: "الصورة كبيرة، اختر صورة أصغر",
  empty: "اختر صورة أول",
  decode: "ما قدرنا نقرأ الصورة، جرّب صورة ثانية",
  failed: "ما وصلت الصورة، جرّب مرة ثانية",
  alt: "اكتب وصفاً قصيراً للصورة",
} as const;
