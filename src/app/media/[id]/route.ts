import { NextResponse } from "next/server";
import { PUBLIC_MEDIA_CACHE_SECONDS } from "@/lib/media/public-rule";
import { defaultPublicMediaDeps, resolvePublicMedia } from "@/lib/media/public";

/**
 * صور الكتالوج للعموم: حاوية catalog فقط (src/lib/media/public.ts). في Supabase تحويل مؤقت إلى رابط
 * موقّع، ومحلياً البايتات من جدول media. غير مفهرس (ترويسة X-Robots-Tag وrobots.txt) وليس في sitemap.
 */
const BASE_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": `public, max-age=${PUBLIC_MEDIA_CACHE_SECONDS}, s-maxage=${PUBLIC_MEDIA_CACHE_SECONDS}`,
} as const;

function notFound(): NextResponse {
  return new NextResponse("Not found", { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "public, max-age=30" } });
}

export async function GET(_request: Request, { params }: RouteContext<"/media/[id]">): Promise<Response> {
  const { id } = await params;
  let media;
  try {
    media = await resolvePublicMedia(id, defaultPublicMediaDeps());
  } catch (error) {
    console.error("[media] تعذّر عرض الصورة", error instanceof Error ? error.message : error);
    return notFound();
  }
  if (!media) return notFound();
  if (media.kind === "redirect") return NextResponse.redirect(media.url, { status: 302, headers: BASE_HEADERS });
  return new NextResponse(Buffer.from(media.bytes), {
    headers: { ...BASE_HEADERS, "Content-Type": media.type, "Content-Length": String(media.bytes.length), "X-Content-Type-Options": "nosniff" },
  });
}
