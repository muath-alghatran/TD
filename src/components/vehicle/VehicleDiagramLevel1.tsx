"use client";

import { Ruler } from "@/components/ui/Ruler";
import { typesWord } from "@/lib/format";
import type { DiagramZone } from "@/lib/diagram-zones";

/** نقطة على المخطط: منطقتها وعدد أنواع القطع فيها */
export interface DiagramPoint {
  zone: DiagramZone;
  types: number;
}

/** نصف قطر منطقة الضغط حول النقطة بوحدات المخطط: 44px على الأقل حين يكون عرض المخطط 330px */
const HIT_RADIUS = 62;

/**
 * مخطط السيارة — المستوى الأول (docs/brief-v1.2.md، المرحلة 3): منظر جانبي عليه نقاط الكهرباء
 * والمكيف فقط. الضغط على نقطة (أو على زرها تحت الرسم) يختارها، والمستوى الثاني يعرض قطعها.
 *
 * الأزرار تحت الرسم هي عناصر التحكم لقارئ الشاشة ولوحة المفاتيح، وعليها اسم النقطة وعدد أنواعها.
 * الرسم نفسه زخرفي (aria-hidden)، والضغط على نقطة فيه اختصار بالمؤشر لنفس الزر.
 */
export function VehicleDiagramLevel1({
  points,
  selectedZone,
  onSelectZone,
}: {
  points: DiagramPoint[];
  selectedZone: string | null;
  onSelectZone: (zoneId: string) => void;
}) {
  return (
    <div className="steel field diagram">
      <div className="plate">
        {/* الرسم يبدأ من y=56: فوق السقف فراغ لا حاجة له على الجوال */}
        <svg viewBox="0 56 900 344" aria-hidden="true" focusable="false">
          <Ruler />
          <line className="ln ln-fine" x1={40} y1={359} x2={862} y2={359} strokeDasharray="6 7" />
          <g>
            <path
              className="ln ln-hi drawn"
              pathLength={1}
              style={{ animationDelay: ".1s" }}
              d="M66 300 L66 246 C68 214 84 204 108 200 L286 176 L372 100 C380 92 392 88 404 88 L566 88 C580 88 592 93 600 102 L664 178 L792 196 C826 202 838 216 838 244 L838 300 Z"
            />
            <path className="glass drawn" pathLength={1} style={{ animationDelay: ".5s" }} d="M388 104 L470 104 L470 172 L322 172 Z" />
            <path className="glass drawn" pathLength={1} style={{ animationDelay: ".6s" }} d="M486 104 L562 104 L640 172 L486 172 Z" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".7s" }} d="M286 176 L838 205" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".75s" }} d="M478 178 L478 297" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".8s" }} d="M240 300 L664 300" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".85s" }} d="M424 194 L456 196" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".88s" }} d="M516 198 L548 200" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".9s" }} d="M372 150 L344 142 L342 156 Z" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".95s" }} d="M66 230 L106 224 L108 244 L66 248" />
            <path className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: ".98s" }} d="M800 212 L836 219 L838 240 L802 234" />
            <circle className="tyre drawn" pathLength={1} style={{ animationDelay: "1s" }} cx={240} cy={300} r={58} />
            <circle className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: "1.1s" }} cx={240} cy={300} r={33} />
            <circle className="tyre drawn" pathLength={1} style={{ animationDelay: "1.05s" }} cx={664} cy={300} r={58} />
            <circle className="ln ln-fine drawn" pathLength={1} style={{ animationDelay: "1.15s" }} cx={664} cy={300} r={33} />
          </g>
          <g>
            {points.map(({ zone }, i) => (
              <g
                key={zone.id}
                className={`node${selectedZone === zone.id ? " is-on" : ""}`}
                style={{ animationDelay: `${1200 + i * 90}ms` }}
                onClick={() => onSelectZone(zone.id)}
              >
                <circle className="hit" cx={zone.x} cy={zone.y} r={HIT_RADIUS} />
                <circle className="aura" cx={zone.x} cy={zone.y} r={48} />
                <circle className="ring" cx={zone.x} cy={zone.y} r={36} />
                <circle className="core" cx={zone.x} cy={zone.y} r={25} />
                <text className="idx" x={zone.x} y={zone.y}>
                  {i + 1}
                </text>
              </g>
            ))}
          </g>
        </svg>
      </div>

      <div className="zone-tabs" role="group" aria-label="نقاط المخطط">
        {points.map(({ zone, types }, i) => (
          <button
            key={zone.id}
            type="button"
            className="zone-tab"
            aria-pressed={selectedZone === zone.id}
            onClick={() => onSelectZone(zone.id)}
          >
            <span className="zone-tab-n" aria-hidden="true">
              {i + 1}
            </span>
            <span className="zone-tab-text">
              <span className="zone-tab-name">{zone.name}</span> <span className="zone-tab-count">{typesWord(types)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
