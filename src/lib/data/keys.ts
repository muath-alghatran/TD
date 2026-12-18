/**
 * أطقم المفاتيح لكل جيل (برومت v2.0، القسم 6): الأنواع والثوابت والدوال الصافية (آمنة لمكوّنات العميل).
 * الطقم مفتاحان دائماً، وكله مع البرمجة في المركز. القراءة في keys.server.ts.
 */
import type { KeySetRow } from "@/data/key-sets";

export type { KeySetRow, KeySetType } from "@/data/key-sets";
export { KEY_SET_ALSO, KEY_SET_FULFILLMENT, KEY_SET_LINE, KEY_SET_NAMES, KEY_SET_UNKNOWN } from "@/data/key-sets";

/** أطقم جيل واحد: البصمة ثم العادي. قائمة فارغة = «نحدد طقم سيارتك ونأكده لك» */
export function keySetsOf<T extends Pick<KeySetRow, "generation_id">>(sets: readonly T[], generationId: string | null | undefined): T[] {
  if (!generationId) return [];
  return sets.filter((k) => k.generation_id === generationId);
}
