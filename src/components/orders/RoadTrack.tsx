import Image from "next/image";
import type { CSSProperties } from "react";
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

/**
 * المسار (docs/brief-v1.2.md §4.8): خط واحد بنقاط دائرية، والدرع عند المرحلة الحالية. المقطوع
 * مصمت أفتح، والقادم نقاط مفرغة. والطلب الحي (live) يسري منه خط متقطع بلون --live إلى المرحلة
 * التالية، ونقطتها تنبض. يتولّد من عدد المراحل والمرحلة الحالية بنِسب مئوية، فيتمدد مع العرض.
 * يُرسم دائماً في حالته النهائية، والحركة CSS فقط فوق هذه الحالة. يسير من اليمين في العربية.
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

  return (
    <div className="road-wrap">
      <div
        className={`road${running ? " is-running" : ""}${nextIndex >= 0 ? " is-live" : ""}`}
        data-motion={motion}
        style={motionVars}
        role="img"
        aria-label={`المرحلة ${toArabicDigits(currentIndex + 1)} من ${toArabicDigits(count)}: ${current.label ?? current.short}`}
      >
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
