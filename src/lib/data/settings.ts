import "server-only";
import { readPublicSettings, type PublicSettings } from "@/lib/db/content";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { PublicSettingKey, PublicSettings } from "@/lib/db/content";
export { PUBLIC_SETTING_DEFAULTS } from "@/lib/db/content";

/**
 * الإعدادات العامة (البرومت 5.11): الدوام والعطل والمواسم وسعة المواعيد والمهل وإظهار الأسعار والتوصيل
 * ورقم الهيكل والضريبة والإرجاع والوزن الحجمي وشرائح السطحة ووضع التجربة. المفتاح الناقص بقيمته الأولى.
 */
export const getPublicSettings = defineReader("getPublicSettings", TAGS.settings, (): Promise<PublicSettings> => readPublicSettings());
