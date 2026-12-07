import { KEY_SETS, type KeySetRow } from "@/data/key-sets";
import { defineReader } from "./define";
import { TAGS } from "./tags";

/* — أطقم المفاتيح لكل جيل (برومت v2.0، القسم 6). الطقم مفتاحان دائماً، وكله مع البرمجة في المركز — */

export type { KeySetRow, KeySetType } from "@/data/key-sets";
export { KEY_SET_ALSO, KEY_SET_FULFILLMENT, KEY_SET_LINE, KEY_SET_NAMES, KEY_SET_UNKNOWN } from "@/data/key-sets";

/** الأطقم المنشورة لكل الأجيال */
export const listKeySets = defineReader("listKeySets", [TAGS.keys, TAGS.prices], (): KeySetRow[] => KEY_SETS.filter((k) => k.published));

/** أطقم جيل واحد: البصمة ثم العادي. قائمة فارغة = «نحدد طقم سيارتك ونأكده لك» */
export function keySetsOf<T extends Pick<KeySetRow, "generation_id">>(sets: readonly T[], generationId: string | null | undefined): T[] {
  if (!generationId) return [];
  return sets.filter((k) => k.generation_id === generationId);
}
