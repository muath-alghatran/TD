import type { MetadataRoute } from "next";
import { allTasfiyaSlugs, getPartsCatalog } from "@/lib/data";
import { SITE_URL } from "@/lib/data/documents";

/** نفس نطاق روابط التحقق والمشاركة: NEXT_PUBLIC_SITE_URL حين يُربط نطاق حقيقي، وإلا رابط الإنتاج الحالي */
const BASE_URL = SITE_URL;

/** الصفحات العامة فقط — «طلباتي» و«كراجي» خاصة بمتصفح كل عميل فلا تُفهرس */
const PUBLIC_PAGES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
  { path: "", priority: 1, changeFrequency: "daily" },
  { path: "/parts", priority: 0.9, changeFrequency: "daily" },
  { path: "/about", priority: 0.8, changeFrequency: "monthly" },
  { path: "/keys", priority: 0.9, changeFrequency: "weekly" },
  { path: "/booking", priority: 0.7, changeFrequency: "monthly" },
  { path: "/symptoms", priority: 0.8, changeFrequency: "monthly" },
  { path: "/tow", priority: 0.7, changeFrequency: "monthly" },
  { path: "/support", priority: 0.6, changeFrequency: "monthly" },
  { path: "/shipping-policy", priority: 0.4, changeFrequency: "monthly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = PUBLIC_PAGES.map((page) => ({
    url: `${BASE_URL}${page.path}`,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  const packageUrls: MetadataRoute.Sitemap = allTasfiyaSlugs().map((slug) => ({
    url: `${BASE_URL}/packages/${slug}`,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  // صفحة لكل قطعة منشورة في المتجر (/parts/<المفتاح>)؛ غير المنشورة تتحول إلى /parts فلا تُدرج
  const { types } = await getPartsCatalog();
  const partUrls: MetadataRoute.Sitemap = types.map((type) => ({
    url: `${BASE_URL}/parts/${type.key}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...pages, ...packageUrls, ...partUrls];
}
