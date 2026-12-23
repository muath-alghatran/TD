import { activityCsv } from "@/components/admin/users/activity-format";
import { loadActivity } from "@/lib/db/admin/users";
import { DbError } from "@/lib/db/exec/types";
import { requireLeader } from "@/lib/db/session";
import { riyadhDate } from "@/lib/domain/working-hours";
import { ACTIVITY_EXPORT_LIMIT, parseActivityQuery } from "@/lib/validation/admin/users";

export const dynamic = "force-dynamic";

/**
 * تصدير سجل النشاط CSV (برومت v3.0 §5.9) بنفس فلاتر الصفحة، للقائد وحده بتطبيق التحقق. UTF-8 بعلامة BOM
 * ليفتحه Excel بالعربي، وحده الأعلى 5000 فعل (الأحدث أولاً). التحقق من الجلسة هنا ثم RLS على الجدول.
 */
export async function GET(request: Request): Promise<Response> {
  let context;
  try {
    context = await requireLeader({ onFail: "throw" });
  } catch (error) {
    const unauthenticated = error instanceof DbError && error.dbMessage === "not_authenticated";
    return new Response(unauthenticated ? "سجّل دخولك أول" : "غير متاح", { status: unauthenticated ? 401 : 404, headers: { "cache-control": "no-store" } });
  }
  const filters = parseActivityQuery(Object.fromEntries(new URL(request.url).searchParams));
  const { rows } = await loadActivity(context.db, filters, { limit: ACTIVITY_EXPORT_LIMIT, offset: 0 });
  // تاريخ الملف بيوم المركز مثل صفوفه، لا بيوم UTC
  const stamp = riyadhDate(new Date());
  return new Response(activityCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="activity-${stamp}.csv"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
