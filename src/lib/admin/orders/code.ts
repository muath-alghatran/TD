/**
 * رمز الطلب من الرابط: «td-42» و«TD-00042» كلاهما ← «TD-00042» (الرمز الفعلي من القاعدة)، وغير الصالح null.
 * دالة صافية فوق src/lib/domain/codes.ts.
 */
import { normalizeRequestCode } from "@/lib/domain/codes";

export function formatRequestCodeInput(input: string): string | null {
  return normalizeRequestCode(input.trim());
}
