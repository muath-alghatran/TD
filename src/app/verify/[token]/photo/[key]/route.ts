import { NextResponse } from "next/server";
import { defaultDocumentPhotoDeps, resolveDocumentPhoto } from "@/lib/media/document-photos";

/**
 * صورة قبل/بعد لوثيقة الصيانة من رمزها (src/lib/media/document-photos.ts): صور تلك الوثيقة وحدها، بلا
 * تخزين مؤقت ولا فهرسة. ما سوى ذلك 404 كأن الصورة غير موجودة.
 */
const HEADERS = { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" } as const;

function notFound(): NextResponse {
  return new NextResponse("Not found", { status: 404, headers: HEADERS });
}

export async function GET(_request: Request, { params }: { params: Promise<{ token: string; key: string }> }): Promise<Response> {
  const { token, key } = await params;
  let media;
  try {
    media = await resolveDocumentPhoto(token, key, defaultDocumentPhotoDeps());
  } catch (error) {
    console.error("[verify] تعذّر عرض صورة الوثيقة", error instanceof Error ? error.message : error);
    return notFound();
  }
  if (!media) return notFound();
  if (media.kind === "redirect") return NextResponse.redirect(media.url, { status: 302, headers: HEADERS });
  return new NextResponse(Buffer.from(media.bytes), {
    headers: { ...HEADERS, "Content-Type": media.type, "Content-Length": String(media.bytes.length), "X-Content-Type-Options": "nosniff" },
  });
}
