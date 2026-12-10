/**
 * طبقات مخطط السيارة الخمس ونقاطه العشر (برومت v2.0، القسم 5). القيم من النموذج المرجعي
 * docs/design/v2/vehicle-diagram.html، واختبار diagram.test.ts يطابقها معه.
 *
 * المحتوى من الجداول: الطبقة نظام من part_systems، والنقطة صف من diagram_zones (اسمها وطبقتها
 * ومفاتيح قطعها بترتيب عرضها). هنا يُضاف له ما يخص الرسم فقط: صف البالون والقطع البعيدة.
 */
import { DIAGRAM_ZONE_ROWS, type DiagramZoneRow } from "@/data/diagram-zones";
import { PART_SYSTEMS, type PartSystemKey } from "@/data/part-systems";
import type { DiagramZoneId } from "@/data/part-types";

export type DiagramLayerId = "all" | PartSystemKey;

export interface DiagramLayer {
  id: DiagramLayerId;
  name: string;
}

/** «الكل» ثم الأنظمة الأربعة بترتيبها وأسمائها في الجدول */
export const DIAGRAM_LAYERS: readonly DiagramLayer[] = [
  { id: "all", name: "الكل" },
  ...[...PART_SYSTEMS].sort((a, b) => a.sort - b.sort).map((system): DiagramLayer => ({ id: system.key, name: system.name })),
];

export interface DiagramZone {
  id: DiagramZoneId;
  /** الرقم المكتوب في البالون */
  n: number;
  layer: PartSystemKey;
  /** صف بالونها: فوق السيارة أو تحتها */
  row: "top" | "bottom";
  name: string;
  /** مفاتيح قطعها بترتيب عرضها */
  parts: readonly string[];
  /** خدمة الحجز التي يفتحها زر «احجز فحص لهذي المنطقة»، أو null للنقطة التي بلا زر */
  booking_service: string | null;
  /** قطع موضعها بعيد عن بقية النقطة: لا تدخل في إطار التكبير، والكاميرا تنتقل لها عند اختيارها */
  remote?: readonly string[];
}

/** ما يخص الرسم في كل نقطة — هندسة لا محتوى، فمكانها هنا لا في الجدول */
const ZONE_GEOMETRY: Readonly<Record<DiagramZoneId, Pick<DiagramZone, "row" | "remote">>> = {
  z1: { row: "top" },
  z2: { row: "top" },
  z3: { row: "top" },
  z4: { row: "top" },
  z5: { row: "top" },
  z6: { row: "bottom" },
  z7: { row: "bottom" },
  z8: { row: "top" },
  z9: { row: "bottom", remote: ["front_pads", "brake_misc"] },
  z10: { row: "bottom" },
};

/**
 * صفوف جدول diagram_zones ومعها هندسة الرسم، بترتيب أرقامها. الصفوف الآن من src/data، ولما تنتقل
 * إلى Supabase تدخل من قارئها (listDiagramZones) لنفس الدالة.
 */
export function joinDiagramZones(rows: readonly DiagramZoneRow[]): DiagramZone[] {
  return [...rows]
    .sort((a, b) => a.n - b.n)
    .map((row): DiagramZone => {
      const { row: balloonRow, remote } = ZONE_GEOMETRY[row.id];
      return {
        id: row.id,
        n: row.n,
        layer: row.layer,
        row: balloonRow,
        name: row.name,
        parts: row.parts,
        booking_service: row.booking_service,
        ...(remote ? { remote } : {}),
      };
    });
}

export const DIAGRAM_ZONES: readonly DiagramZone[] = joinDiagramZones(DIAGRAM_ZONE_ROWS);

const ZONE_BY_ID: ReadonlyMap<string, DiagramZone> = new Map(DIAGRAM_ZONES.map((zone) => [zone.id, zone]));

/** النقطة برقمها. الرقم من نوع DiagramZoneId له نقطة دائماً، والنص الحر (من رابط مثلاً) قد لا يكون له */
export function zoneById(id: DiagramZoneId): DiagramZone;
export function zoneById(id: string): DiagramZone | undefined;
export function zoneById(id: string): DiagramZone | undefined {
  return ZONE_BY_ID.get(id);
}

/** نقاط طبقة بترتيبها، و«الكل» يرجع العشر */
export function zonesOfLayer(layer: DiagramLayerId): readonly DiagramZone[] {
  return layer === "all" ? DIAGRAM_ZONES : DIAGRAM_ZONES.filter((zone) => zone.layer === layer);
}
