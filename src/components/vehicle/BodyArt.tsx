import type { ReactNode } from "react";
import type { BodyType } from "@/data/vehicles";

/**
 * رسومات الهياكل العشرة بخط المخططات — جانبية عامة لا نسخة من موديل بعينه ولا شعارات،
 * بأسلوب رسومات الباقات السابقة نفسه (السيدان المتوسطة والـSUV الكبير منقولتان منها كما هما).
 * ترسم بلون النص الحالي (currentColor)، والمقدمة يساراً: السيارة تسير في اتجاه الطريق العربي.
 */

function Wheels({ at, r = 10 }: { at: [number, number]; r?: number }) {
  return (
    <>
      {at.map((x) => (
        <g key={x}>
          <circle cx={x} cy={53} r={r} />
          <circle cx={x} cy={53} r={r * 0.4} />
        </g>
      ))}
    </>
  );
}

const GLASS = { fill: "currentColor", fillOpacity: 0.12 } as const;

const BODIES: Record<BodyType, ReactNode> = {
  "sedan-small": (
    <>
      <path d="M16 53v-8q0-5 5-6l20-3 14-11q3-2 7-2h34q4 0 7 2l13 10 14 1q5 1 5 6v11h-7a12 12 0 0 0-24 0h-48a12 12 0 0 0-24 0z" />
      <path d="M45 34l11-8h19v8z" {...GLASS} />
      <path d="M79 26h16q2 0 4 1l9 7H79z" {...GLASS} />
      <path d="M77 25v28M18 45h7M128 43h5" strokeOpacity={0.6} />
      <Wheels at={[44, 116]} r={9} />
    </>
  ),
  "sedan-mid": (
    <>
      <path d="M6 53v-8q0-5 5-6l24-3 16-12q3-2 7-2h40q4 0 7 2l16 11 17 1q5 1 5 6v11h-12a13 13 0 0 0-26 0h-54a13 13 0 0 0-26 0z" />
      <path d="M42 34l12-9h22v9z" {...GLASS} />
      <path d="M80 25h20q2 0 4 1l10 8H80z" {...GLASS} />
      <path d="M78 24v29M10 45h8M137 43h6" strokeOpacity={0.6} />
      <Wheels at={[38, 118]} />
    </>
  ),
  "sedan-large": (
    <>
      <path d="M2 53v-8q0-5 5-6l28-3 16-12q3-2 7-2h46q4 0 7 2l16 11 21 1q5 1 5 6v11h-18a13 13 0 0 0-26 0h-60a13 13 0 0 0-26 0z" />
      <path d="M41 34l12-9h24v9z" {...GLASS} />
      <path d="M81 25h22q2 0 4 1l10 8H81z" {...GLASS} />
      <path d="M79 23v30M6 45h8M145 43h6" strokeOpacity={0.6} />
      <Wheels at={[36, 122]} />
    </>
  ),
  hatchback: (
    <>
      <path d="M18 53v-9q0-5 5-6l16-3 15-12q3-2 7-2h44q5 0 7 4l8 15 2 4v9h-8a12 12 0 0 0-24 0h-34a12 12 0 0 0-24 0z" />
      <path d="M44 33l12-9h17v9z" {...GLASS} />
      <path d="M77 24h26q3 0 5 3l4 6H77z" {...GLASS} />
      <path d="M75 22v31M20 44h7M116 41h4" strokeOpacity={0.6} />
      <Wheels at={[44, 102]} r={9} />
    </>
  ),
  "suv-small": (
    <>
      <path d="M12 53V41q0-4 4-5l22-3 11-12q2-2 5-2h66q3 0 4 3l6 13q5 1 5 5v13h-6a13 13 0 0 0-26 0h-48a13 13 0 0 0-26 0z" />
      <path d="M42 31l9-10h28v10z" {...GLASS} />
      <path d="M83 21h22v10H83z" {...GLASS} />
      <path d="M109 21h10q2 0 3 2l3 8h-16z" {...GLASS} />
      <path d="M81 19v34M14 42h7M128 40h5" strokeOpacity={0.6} />
      <Wheels at={[42, 116]} />
    </>
  ),
  "suv-mid": (
    <>
      <path d="M8 53V40q0-4 4-5l26-2 11-15q2-2 5-2h76q3 0 4 3l4 14q5 1 5 6v14h-12a13 13 0 0 0-26 0h-52a13 13 0 0 0-26 0z" />
      <path d="M42 31l9-12h33v12z" {...GLASS} />
      <path d="M88 19h24v12H88z" {...GLASS} />
      <path d="M116 19h12l3 12h-15z" {...GLASS} />
      <path d="M86 17v36M11 42h8M137 40h5" strokeOpacity={0.6} />
      <Wheels at={[40, 118]} />
    </>
  ),
  "suv-large": (
    <>
      <path d="M8 53V40q0-4 4-5l26-2 12-16q2-2 5-2h82q3 0 4 3l4 15q5 1 5 6v14h-17a13 13 0 0 0-26 0h-54a13 13 0 0 0-26 0z" />
      <path d="M60 15v-3h70v3" strokeOpacity={0.6} />
      <path d="M42 31l9-12h35v12z" {...GLASS} />
      <path d="M90 19h26v12H90z" {...GLASS} />
      <path d="M120 19h13l3 12h-16z" {...GLASS} />
      <path d="M88 17v36M12 42h8M143 40h6" strokeOpacity={0.6} />
      <Wheels at={[40, 120]} />
    </>
  ),
  pickup: (
    <>
      <path d="M6 53V41q0-4 4-5l24-2 10-15q2-2 5-2h36q3 0 3 3v13h62q4 0 4 4v16h-17a13 13 0 0 0-26 0h-60a13 13 0 0 0-26 0z" />
      <path d="M38 31l8-11h18v11z" {...GLASS} />
      <path d="M68 20h16v11H68z" {...GLASS} />
      <path d="M66 18v35M88 37h62M9 42h8M148 40h5" strokeOpacity={0.6} />
      <Wheels at={[38, 124]} />
    </>
  ),
  "pickup-large": (
    <>
      <path d="M2 53V39q0-4 4-5l25-2 10-16q2-2 5-2h52q3 0 3 3v15h53q4 0 4 4v17h-17a13 13 0 0 0-26 0h-68a13 13 0 0 0-26 0z" />
      <path d="M35 30l8-13h21v13z" {...GLASS} />
      <path d="M68 17h15v13H68z" {...GLASS} />
      <path d="M86 17h12v13H86z" {...GLASS} />
      <path d="M66 15v38M84 15v38M101 36h53M5 40h8M152 39h5" strokeOpacity={0.6} />
      <Wheels at={[34, 128]} />
    </>
  ),
  van: (
    <>
      <path d="M4 53V38q0-4 3-6l14-18q3-4 8-4h112q5 0 6 5v38h-11a13 13 0 0 0-26 0h-62a13 13 0 0 0-26 0z" />
      <path d="M11 31l11-15h10v15z" {...GLASS} />
      <path d="M38 16h24v15H38zM66 16h24v15H66zM94 16h24v15H94zM122 16h19v15h-19z" {...GLASS} />
      <path d="M64 13v40M64 36h28M6 40h6M143 38h4" strokeOpacity={0.6} />
      <Wheels at={[35, 123]} />
    </>
  ),
};

export function BodyArt({ body, className, title }: { body: BodyType; className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 160 72"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinejoin="round"
      strokeLinecap="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path d="M2 63h156" strokeOpacity={0.35} />
      {BODIES[body] ?? BODIES["sedan-mid"]}
    </svg>
  );
}
