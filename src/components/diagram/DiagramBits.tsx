import { VB } from "@/lib/diagram/model";
import { partCount } from "@/lib/diagram/zone-parts";
import type { DiagramZone } from "@/lib/diagram/zones";

/**
 * ما يشترك فيه وجها المخطط: نسخة الخادم الثابتة (DiagramShell) والمخطط التفاعلي (VehicleDiagram).
 * بلا حالة ولا أحداث، فيُعرض من الخادم كما يُعرض في المتصفح، والوجهان يخرجان بالشكل نفسه.
 */

/** معرّف مجموعة أزرار النقاط: هدف «كل النقاط» في نسخة الخادم */
export const ZONES_ID = "dg-zones";

/** سطر الإرشاد تحت الرسم */
export const HINT = { idle: "اضغط رقم النقطة وتطلع قطعها.", zone: "اضغط القطعة أو بطاقتها." } as const;

/** صنف زر «احجز فحص لهذي المنطقة»: الزر الثانوي في نظام التصميم، وحاويته .dg-book */
export const BOOK_BUTTON_CLASS = "btn btn-secondary";

/** موضع عنصر فوق الرسم والرسم كامل: نسبتان مئويتان من عرض اللوحة وارتفاعها */
export function homeSpot(at: readonly [number, number]): { left: string; top: string } {
  return { left: ((at[0] / VB.w) * 100).toFixed(3) + "%", top: ((at[1] / VB.h) * 100).toFixed(3) + "%" };
}

export const BACK_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

/** محتوى زر النقطة: رقمها واسمها وعدد قطعها */
export function ZoneTabBody({ zone, count }: { zone: DiagramZone; count: number }) {
  const { n, word } = partCount(count);
  return (
    <>
      <span className="zone-tab-n" aria-hidden="true">
        {zone.n}
      </span>
      <span className="zone-tab-text">
        <span className="zone-tab-name">{zone.name}</span>
        <span className="zone-tab-count">
          {n !== null ? (
            <>
              <span className="num">{n}</span>{" "}
            </>
          ) : null}
          {word}
        </span>
      </span>
    </>
  );
}
