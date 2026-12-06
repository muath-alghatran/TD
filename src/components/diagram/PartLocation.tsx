import type { DiagramZoneId } from "@/data/part-types";
import type { BodyType } from "@/lib/data/vehicles";
import { diagramBody } from "@/lib/diagram/bodies";
import { VB } from "@/lib/diagram/model";
import { renderCar } from "@/lib/diagram/render";
import { DIAGRAM_STYLE_PRECEDENCE, DiagramStateStyle } from "./DiagramStateStyle";

/** مفتاح قطعة كما في جدول part_types: يدخل في محدد CSS، فلا يُقبل غير هذا الشكل */
const SAFE_KEY = /^[a-z0-9_]+$/;

const round = (n: number): number => Math.round(n * 10) / 10;

export interface PartLocationProps {
  /** هيكل سيارة العميل */
  body: BodyType;
  /** نقطة القطعة في المخطط */
  zoneId: DiagramZoneId;
  /** مفتاح القطعة في جدول part_types */
  partKey: string;
  className?: string;
}

/**
 * «مكانها في السيارة»: رسم صغير زخرفي للسيارة كاملة والقطعة مضاءة بلون الحالة الحية والباقي هادئ.
 * نفس ناتج مولّد المخطط ونفس قواعد حالته (data-zone و data-part على جذره)، بلا بالونات ولا خطوط
 * دليل ولا عناصر تحكم، وبمستوى التفصيل 1. سطحه سطح مربع الرسم في البلوك الكحلي، فيصلح فوق بطاقة
 * فاتحة وفوق بطاقة ليلية. النص «مكانها: …» يكتبه من يستخدمه بجانبه.
 */
export function PartLocation({ body, zoneId, partKey, className }: PartLocationProps) {
  const spec = diagramBody(body);
  const { svg, scene } = renderCar(spec);
  const pin = scene.pins[zoneId + ":" + partKey];
  // الإطار حول السيارة نفسها: صفّا البالونات فوقها وتحتها فارغان هنا
  const x = scene.car[0] - 16;
  const y = VB.G - spec.H - 16;
  const w = scene.car[2] - scene.car[0] + 32;
  const h = spec.H + 16 + 14;
  // قطع النقطة الأخرى تهدأ مثل بقية السيارة، فلا يضيء غير القطعة نفسها
  const zone = `[data-zone="${zoneId}"]`;
  const quiet = SAFE_KEY.test(partKey)
    ? `.dg-loc${zone}[data-part="${partKey}"] .cmp${zone}:not([data-part="${partKey}"]){--c:var(--dg-ghost);--w:1px;--f:0%;opacity:.42}`
    : null;
  return (
    <div className={"steel dg dg-loc tdd" + (className ? " " + className : "")} aria-hidden="true" data-layer="all" data-zone={zoneId} data-part={partKey} data-focus="1" data-lod="1">
      <DiagramStateStyle />
      {quiet ? (
        <style href={"td-diagram-loc-" + zoneId + "-" + partKey} precedence={DIAGRAM_STYLE_PRECEDENCE}>
          {quiet}
        </style>
      ) : null}
      <svg
        className="car"
        viewBox={[x, y, w, h].map(round).join(" ")}
        focusable="false"
        // نص يولّده src/lib/diagram/render.ts من مواصفات الهيكل في المستودع، لا مدخلات مستخدم
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      {pin ? <span className="pin" data-s="sel" style={{ left: (((pin[0] - x) / w) * 100).toFixed(2) + "%", top: (((pin[1] - y) / h) * 100).toFixed(2) + "%" }} /> : null}
    </div>
  );
}
