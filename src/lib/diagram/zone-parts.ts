/**
 * قطع كل نقطة كما يعرضها المخطط: ترتيبها من جدول النقاط (zones.ts)، وما يظهر منها هو المنشور في
 * الموقع فقط. والعدد المكتوب على زر النقطة من هذه القائمة بعد التصفية.
 */
import type { DiagramZoneId } from "@/data/part-types";
import { bookingHref } from "@/lib/booking-link";
import { ZONE_ANCHOR_PREFIX } from "./zone-hash";
import { DIAGRAM_ZONES, type DiagramZone } from "./zones";

/** القطعة كما يحتاجها المخطط: مفتاحها واسمها في الموقع ونقطتها */
export interface ZonePart {
  key: string;
  name: string;
  zone_id: DiagramZoneId;
}

/** من أنواع القطع المنشورة: ما له نقطة في المخطط، بالشكل الذي يحتاجه المخطط */
export function placedParts(types: readonly { key: string; name: string; zone_id: DiagramZoneId | null }[]): ZonePart[] {
  return types.flatMap((t) => (t.zone_id ? [{ key: t.key, name: t.name, zone_id: t.zone_id }] : []));
}

/** نقطة مع قطعها المنشورة بترتيب عرضها */
export interface ZoneWithParts<P extends ZonePart = ZonePart> {
  zone: DiagramZone;
  parts: readonly P[];
}

/**
 * النقاط العشر، كل واحدة بقطعها المنشورة بترتيب جدول النقاط. القطعة المكتوبة في نقطتين (اللمبات في
 * الأنوار الأمامية والخلفية) تظهر في الاثنتين، فالمعتبر وجود مفتاحها في المنشور لا حقل نقطتها.
 */
export function zonesWithParts<P extends ZonePart>(parts: readonly P[]): readonly ZoneWithParts<P>[] {
  const byKey = new Map(parts.map((part) => [part.key, part]));
  return DIAGRAM_ZONES.map((zone) => ({
    zone,
    parts: zone.parts.flatMap((key) => {
      const part = byKey.get(key);
      return part ? [part] : [];
    }),
  }));
}

/** عدد القطع بصيغته العربية: الرقم (أو null حين يكفي اللفظ) ثم المعدود */
export interface PartCount {
  /** الرقم المكتوب قبل المعدود، أو null للواحدة والاثنتين وللنقطة الفارغة */
  n: number | null;
  word: string;
}

/** «قطعة واحدة»، «قطعتان»، «3 قطع» إلى «10 قطع»، ثم «11 قطعة» */
export function partCount(n: number): PartCount {
  if (n <= 0) return { n: null, word: "لا قطع" };
  if (n === 1) return { n: null, word: "قطعة واحدة" };
  if (n === 2) return { n: null, word: "قطعتان" };
  return { n, word: n <= 10 ? "قطع" : "قطعة" };
}

/** نص زر الحجز في لوحة النقطة */
export const ZONE_BOOKING_LABEL = "احجز فحص لهذي المنطقة";

/** ملاحظة الحجز من نقطة في المخطط: «فحص منطقة: <اسم النقطة>»، والاسم كما يكتبه المخطط */
export function zoneBookingNote(zone: Pick<DiagramZone, "name">): string {
  return `فحص منطقة: ${zone.name}`;
}

/**
 * رابط «احجز فحص لهذي المنطقة»: حجز خدمة النقطة (العمود booking_service) واسم النقطة في الملاحظات،
 * بنفس باني رابط العرَض واللمبة. null للنقطة التي بلا خدمة: لا زر لها.
 */
export function zoneBookingHref(zone: Pick<DiagramZone, "name" | "booking_service">): string | null {
  return zone.booking_service ? bookingHref(zone.booking_service, zoneBookingNote(zone)) : null;
}

/** معرّف قائمة النقطة داخل الصفحة: هدف رابطها بدون JavaScript، ورابط مباشر يفتحها مع JavaScript */
export function zoneAnchor(id: DiagramZoneId): string {
  return ZONE_ANCHOR_PREFIX + id;
}

/** النقطة التي يشير لها جزء الرابط بعد #، أو null */
export function zoneFromHash(hash: string): DiagramZoneId | null {
  const id = hash.replace(/^#/, "");
  const zone = DIAGRAM_ZONES.find((z) => zoneAnchor(z.id) === id);
  return zone ? zone.id : null;
}
