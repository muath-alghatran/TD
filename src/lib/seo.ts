/**
 * بيانات الصفحة للبحث والمشاركة: العنوان والوصف، ووصف المشاركة (og:description) خاص بكل
 * صفحة — تعريف openGraph في صفحة يُسقط الموروث من الجذر، فنعيد الصورة معه دائماً.
 */
import type { Metadata } from "next";
import { CENTER } from "./center-info";

const OG_IMAGE = { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: `${CENTER.nameAr}: ${CENTER.tagline}` };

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
