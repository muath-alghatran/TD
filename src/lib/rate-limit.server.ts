import "server-only";
/**
 * عدّاد المحاولات بمفتاح الخادم. دالة check_rate_limit لا ينفّذها الزائر ولا العميل ولا الموظف بجلسته
 * (ترحيل التشديد الأمني): من ينادي العدّاد مباشرة يستنزف حد غيره (جوال عميل، أو عنوان جهاز). الخادم يحدد
 * الموضوع ثم يعدّ بالمفتاح السري. بلا مفتاح لا عدّ ممكن، فيُرفض الطلب (لا عدّ = لا مرور).
 */
import { serviceExecutor } from "@/lib/db/exec";
import { dbRateLimiter, type RateLimiter } from "./rate-limit";

const DENY: RateLimiter = { allow: async () => false };

export function serverRateLimiter(): RateLimiter {
  try {
    return dbRateLimiter(serviceExecutor());
  } catch (error) {
    console.error("[rate-limit] لا منفّذ للخادم، تُرفض المحاولات", error instanceof Error ? error.message : error);
    return DENY;
  }
}
