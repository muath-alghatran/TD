/**
 * POST /api/revalidate — تنادي به اللوحة (مشروع آخر في Vercel) مشروعَ الموقع بعد كل تعديل محتوى أو سعر،
 * فيتحدث بلا نشر: Authorization: Bearer <REVALIDATE_SECRET> وجسم { tags: [...] } من TAGS فقط.
 * بلا سر في البيئة يرجع 404 (المسار معطّل)، والسر الخطأ 401، والوسم غير المعروف 400.
 */
import { revalidateTag } from "next/cache";
import { checkRevalidateRequest } from "@/lib/db/revalidate";

export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const check = checkRevalidateRequest({ authorization: request.headers.get("authorization"), body, secret: process.env.REVALIDATE_SECRET });
  if (!check.ok) return Response.json({ revalidated: false, error: check.error }, { status: check.status });
  for (const tag of check.tags) revalidateTag(tag, "max");
  return Response.json({ revalidated: true, tags: check.tags, now: Date.now() });
}
