import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/data/documents";

/**
 * الموقع مفتوح للفهرسة، عدا ما يخص متصفح العميل نفسه (الطلبات، كراجي، الدخول، التحقق من وثيقة)
 * واللوحة التجريبية وأدوات التطوير. خريطة الموقع في sitemap.ts بالنطاق نفسه.
 */
export const PRIVATE_PATHS = ["/admin", "/orders", "/garage", "/login", "/verify", "/styleguide", "/progress"] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
