/**
 * قطع كل نقطة كما يعرضها المخطط: ترتيبها من جدول النقاط (zones.ts)، وما يظهر منها هو المنشور في
 * الموقع فقط. والعدد المكتوب على زر النقطة من هذه القائمة بعد التصفية.
 */
import type { DiagramZoneId } from "@/data/part-types";
import { DIAGRAM_ZONES, type DiagramZone } from "./zones";

/** القطعة كما يحتاجها المخطط: مفتاحها واسمها في الموقع ونقطتها */
export interface ZonePart {
  key: string;
  name: string;
  zone_id: DiagramZoneId;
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

/** معرّف قائمة النقطة داخل الصفحة: هدف رابطها بدون JavaScript، ورابط مباشر يفتحها مع JavaScript */
export function zoneAnchor(id: DiagramZoneId): string {
  return "dg-" + id;
}

/** النقطة التي يشير لها جزء الرابط بعد #، أو null */
export function zoneFromHash(hash: string): DiagramZoneId | null {
  const id = hash.replace(/^#/, "");
  const zone = DIAGRAM_ZONES.find((z) => zoneAnchor(z.id) === id);
  return zone ? zone.id : null;
}
