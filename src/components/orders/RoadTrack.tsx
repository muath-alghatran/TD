import Image from "next/image";
import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/Icon";
import { toArabicDigits } from "@/lib/format";
import type { OrderStage, StageState } from "@/lib/order-progress";

/** محطة على المسار — OrderStage يطابقها، ومحطات الرحلة في الرئيسية كذلك */
export interface RoadStop {
  key: string;
  short: string;
  /** الاسم الكامل لقارئ الشاشة، مثل «تجهيز القطعة» */
  label?: string;
  state: StageState;
}

/**
 * journey: رحلة الزائر في الرئيسية — الدرع يقف عند كل محطة حتى التسليم.
 * progress: الطلب النشط — المنجزات تمتلئ متتالية والدرع ينبض مرة عند مرحلته.
 */
export type RoadMotion = "journey" | "progress";

/** صفّا الدائرة المطبوعة: المحطات الزوجية فوق والفردية تحت، وبينهما وصلة مائلة 45° */
const CIRCUIT_ROWS = [14, 38] as const;
/** نصف عرض الوصلة المائلة = نصف الفرق بين الصفين، فتبقى زاويتها 45° مهما تمدد المسار */
const DIAGONAL_HALF = (CIRCUIT_ROWS[1] - CIRCUIT_ROWS[0]) / 2;

/**
 * المسار (docs/brief-v1.2.md §4.8) بشكلين من نفس المراحل، ويظهر أحدهما حسب الوضع
 * (‎--road-straight و--road-circuit في globals.css):
 * - الفاتح: خط واحد بنقاط دائرية، والدرع عند المرحلة الحالية.
 * - الليلي: دائرة مطبوعة متعرجة بزوايا 45°، والمرحلة الحالية قرص كهرماني فيه صاعقة.
 * في الاثنين: المقطوع مصمت أفتح، والقادم نقاط مفرغة، والطلب الحي (live) يسري منه خط متقطع بلون
 * --live إلى المرحلة التالية ونقطتها تنبض. يتولّدان من عدد المراحل والمرحلة الحالية بنِسب مئوية،
 * فيتمددان مع العرض. يُرسمان في الحالة النهائية، والحركة CSS فقط فوقها. يسيران من اليمين في العربية.
 */
export function RoadTrack({
  stages,
  currentIndex,
  delivered,
  motion,
  running = false,
  live = false,
}: {
  stages: RoadStop[];
  currentIndex: number;
  delivered: boolean;
  motion?: RoadMotion;
  running?: boolean;
  /** الطلب قائم: يظهر الخط الساري ونبض المرحلة التالية */
  live?: boolean;
}) {
  const count = stages.length;
  const at = (i: number) => ((i + 0.5) / count) * 100;
  const current = stages[currentIndex];
  const nextIndex = live && !delivered && currentIndex < count - 1 ? currentIndex + 1 : -1;
  // المقطوع من أول محطة إلى الحالية — عرضه بالنسبة لعرض المسار كله
  const doneWidth = (currentIndex / count) * 100;
  const motionVars = {
    // نقطة بداية الحركة: الدرع عند المحطة الأولى
    "--from": `${(currentIndex * 100) / count}%`,
    "--c": currentIndex,
    "--half": `${50 / count}%`,
  } as CSSProperties;

  const stateClass = `${running ? " is-running" : ""}${nextIndex >= 0 ? " is-live" : ""}`;
  // إحداثيات الدائرة المطبوعة: SVG يُقاس من اليسار، والمسار يبدأ من اليمين
  const cx = (i: number) => 100 - at(i);
  const cy = (i: number) => CIRCUIT_ROWS[i % 2];

  return (
    <div className="road-wrap">
      <div
        className="road-art"
        role="img"
        aria-label={`المرحلة ${toArabicDigits(currentIndex + 1)} من ${toArabicDigits(count)}: ${current.label ?? current.short}`}
      >
        <div className={`road${stateClass}`} data-motion={motion} style={motionVars}>
          <i className="road-line" />
          <i className="road-done" style={{ width: `${doneWidth}%` }} />
          {nextIndex >= 0 && (
            <i
              className="road-flow"
              style={{ insetInlineStart: `calc(${at(currentIndex)}% + 16px)`, width: `calc(${100 / count}% - 24px)` }}
            />
          )}
          {stages.map((stage, i) => {
            if (i === currentIndex) return null;
            const position = { insetInlineStart: `${at(i)}%`, "--i": i } as CSSProperties;
            if (stage.state === "failed") return <i key={stage.key} className="road-stop failed" style={position} />;
            return (
              <span key={stage.key}>
                <i className={`road-stop next${i === nextIndex ? " is-next" : ""}`} style={position} />
                {stage.state === "done" && <i className="road-stop fill" style={position} />}
              </span>
            );
          })}
          <span className="road-car">
            <Image
              src="/brand/td-shield.png"
              alt=""
              width={30}
              height={34}
              className="road-mark"
              style={{ insetInlineStart: `${at(currentIndex)}%` }}
            />
          </span>
        </div>

        {/* الدائرة المطبوعة: الخطوط الأفقية بنِسب مئوية، والوصلات المائلة والأقراص بالبكسل حول نقطها */}
        <svg className={`circuit${stateClass}`} data-motion={motion} style={motionVars} width="100%" height="56" focusable="false">
          {stages.slice(0, -1).map((stage, i) => {
            const from = cx(i);
            const to = cx(i + 1);
            const mid = (from + to) / 2;
            const state = i < currentIndex ? "done" : i === currentIndex && nextIndex >= 0 ? "flow" : "todo";
            return (
              <g key={stage.key} className={`cx-seg ${state}`} style={{ "--i": i } as CSSProperties}>
                <line className="cx-base" x1={`${from}%`} y1={cy(i)} x2={`${mid}%`} y2={cy(i)} />
                <line className="cx-base" x1={`${mid}%`} y1={cy(i + 1)} x2={`${to}%`} y2={cy(i + 1)} />
                {state !== "todo" && (
                  <>
                    <line className="cx-over" x1={`${from}%`} y1={cy(i)} x2={`${mid}%`} y2={cy(i)} />
                    <line className="cx-over" x1={`${mid}%`} y1={cy(i + 1)} x2={`${to}%`} y2={cy(i + 1)} />
                  </>
                )}
                <svg x={`${mid}%`} overflow="visible">
                  {/* يغطي طرفي الخطين الأفقيين حول الوصلة، ثم تُرسم الوصلة المائلة فوقه */}
                  <rect className="cx-gap" x={-DIAGONAL_HALF} y={CIRCUIT_ROWS[0] - 3} width={DIAGONAL_HALF * 2} height={CIRCUIT_ROWS[1] - CIRCUIT_ROWS[0] + 6} />
                  <line className="cx-base" x1={DIAGONAL_HALF} y1={cy(i)} x2={-DIAGONAL_HALF} y2={cy(i + 1)} />
                  {state !== "todo" && <line className="cx-over" x1={DIAGONAL_HALF} y1={cy(i)} x2={-DIAGONAL_HALF} y2={cy(i + 1)} />}
                </svg>
              </g>
            );
          })}
          {stages.map((stage, i) => {
            if (i === currentIndex) return null;
            const kind = stage.state === "failed" ? "failed" : stage.state === "done" ? "done" : i === nextIndex ? "is-next" : "todo";
            return (
              <svg key={stage.key} x={`${cx(i)}%`} y={cy(i)} overflow="visible" className={`cx-stop ${kind}`} style={{ "--i": i } as CSSProperties}>
                {i === nextIndex && <circle className="cx-pulse" r={6} />}
                <circle className="cx-dot" r={i === nextIndex ? 5.5 : 5} />
              </svg>
            );
          })}
          <svg
            x={`${cx(currentIndex)}%`}
            y={cy(currentIndex)}
            overflow="visible"
            className="cx-stop cx-current"
            style={{ "--i": currentIndex } as CSSProperties}
          >
            <g className="cx-mark">
              <circle className="cx-halo" r={13} />
              <circle className="cx-disc" r={9} />
              <g className="cx-bolt" transform="translate(-5.5 -5.5)">
                <Icon name="zap" size={11} />
              </g>
            </g>
          </svg>
        </svg>
      </div>
      <div className="road-labels" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
        {stages.map((stage, i) => (
          <span
            key={stage.key}
            className={`road-label${i === currentIndex ? " on" : ""}`}
            data-label={stage.short}
            style={{ "--i": i } as CSSProperties}
          >
            {/* الاسم العريض طبقة CSS فوق العادي (::after من data-label) — تتلاشى بدل تحريك font-weight، ولا يتكرر الاسم في النص */}
            <span className="lbl-off">{stage.short}</span>{" "}
          </span>
        ))}
      </div>
    </div>
  );
}

/** شريط المراحل الست المختصر — لقائمة «طلباتي» */
export function StageBar({ stages }: { stages: { key: string; state: OrderStage["state"] }[] }) {
  return (
    <div className="progress-6" style={{ gridTemplateColumns: `repeat(${stages.length}, 1fr)` }} aria-hidden="true">
      {stages.map((stage) => (
        <i key={stage.key} className={stage.state === "next" ? undefined : stage.state} />
      ))}
    </div>
  );
}
