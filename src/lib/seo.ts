/**
 * بيانات الصفحة للبحث والمشاركة: العنوان والوصف، ووصف المشاركة (og:description) خاص بكل
 * صفحة — تعريف openGraph في صفحة يُسقط الموروث من الجذر، فنعيد الصورة معه دائماً.
 */
import type { Metadata } from "next";
import shareImage from "@/app/opengraph-image.jpg";
import { CENTER } from "./center-info";

/**
 * رابط صورة المشاركة وفيه بصمة محتواها: منصات المشاركة تحفظ الصورة برابطها، فالصورة الجديدة
 * (npm run share:image) يتغير رابطها تلقائياً ولا تبقى القديمة في معاينة الروابط.
 *
 * الرابط النسبي يكتمل بنطاق الموقع (metadataBase). في معاينات Vercel يُكتب بنطاق المعاينة
 * نفسها — كما يفعل Next مع ملف twitter-image — لأن الملف ببصمته موجود في المعاينة قبل أن
 * يصل الإنتاج.
 */
const PREVIEW_HOST =
  process.env.VERCEL_ENV === "preview" ? process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL : undefined;

export const OG_IMAGE_URL = PREVIEW_HOST ? `https://${PREVIEW_HOST}${shareImage.src}` : shareImage.src;

const OG_IMAGE = { url: OG_IMAGE_URL, width: 1200, height: 630, alt: `${CENTER.nameAr}: ${CENTER.tagline}` };

export function pageMetadata({
  title,
  description,
  path,
  noindex = false,
}: {
  title: string;
  description: string;
  /** المسار للرابط القانوني، مثل "/keys" */
  path?: string;
  noindex?: boolean;
}): Metadata {
  const full = `${title} — ${CENTER.nameAr}`;
  return {
    title,
    description,
    ...(path ? { alternates: { canonical: path } } : {}),
    openGraph: {
      type: "website",
      locale: "ar_SA",
      siteName: CENTER.nameAr,
      title: full,
      description,
      ...(path ? { url: path } : {}),
      images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: full, description },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
