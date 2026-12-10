import { useId } from "react";
import type { BodyType } from "@/lib/data/vehicles";
import { diagramBody } from "@/lib/diagram/bodies";
import { HOME_VIEW, viewBoxAttr } from "@/lib/diagram/camera";
import { renderCar } from "@/lib/diagram/render";
import { ZONE_BOOKING_LABEL, zoneAnchor, zoneBookingHref, zonesWithParts, type ZonePart } from "@/lib/diagram/zone-parts";
import { DIAGRAM_LAYERS } from "@/lib/diagram/zones";
import { BACK_ICON, BOOK_BUTTON_CLASS, HINT, ZONES_ID, ZoneTabBody, homeSpot } from "./DiagramBits";
import { DiagramStateStyle } from "./DiagramStateStyle";
import "./diagram.css";

export interface DiagramShellProps {
  /** أي الرسومات العشرة */
  body: BodyType;
  /** اسم نوع الهيكل، مثل «سيدان متوسطة» */
  bodyLabel: string;
  /** أنواع القطع المنشورة التي لها نقطة */
  parts: readonly ZonePart[];
  /** بداية رابط صفحة القطعة */
  partHrefBase?: string;
}

const HOME_VIEWBOX = viewBoxAttr(HOME_VIEW);

/**
 * نسخة الخادم من مخطط السيارة (برومت v2.1، القسم 7): الرسم كاملاً بأبعاده، وأزرار النقاط روابط لقوائم
 * قطعها داخل المكوّن (‎:target‎)، وتحت كل قائمة زر حجز فحص المنطقة. مكوّن خادم بلا حالة ولا JavaScript:
 * هو ما يراه من لا يعمل عنده JavaScript، وما يُرسم أولاً لغيره حتى يُحمَّل منطق المخطط التفاعلي
 * (VehicleDiagram) فيحل مكانه في الصندوق نفسه — LazyDiagram يتولى التبديل. شكله شكل المخطط التفاعلي
 * والرسم كامل بلا نقطة مفتوحة، فالتبديل لا يحرّك شيئاً.
 */
export function DiagramShell({ body, bodyLabel, parts, partHrefBase = "/parts/" }: DiagramShellProps) {
  const titleId = useId();
  const { svg, scene } = renderCar(diagramBody(body));
  const zones = zonesWithParts(parts);
  return (
    <section className="steel block dg tdd" aria-labelledby={titleId} data-layer="all">
      <DiagramStateStyle />
      <div className="dg-head">
        <h2 id={titleId}>مخطط السيارة</h2>
        <span className="dg-car">{bodyLabel}</span>
      </div>
      <div className="dg-layers" role="group" aria-label="طبقات المخطط">
        {DIAGRAM_LAYERS.map((layer) => (
          <button key={layer.id} type="button" className="chip" data-layer={layer.id} aria-pressed={layer.id === "all"}>
            {layer.name}
          </button>
        ))}
      </div>
      <div className="dg-grid">
        <div className="dg-main">
          <div className="dg-stage">
            <svg
              className="car is-in"
              viewBox={HOME_VIEWBOX}
              aria-hidden="true"
              focusable="false"
              // نص يولّده src/lib/diagram/render.ts من مواصفات الهيكل في المستودع، لا مدخلات مستخدم
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            <div className="dg-over" aria-hidden="true">
              {zones.map(({ zone, parts: zoneParts }) => (
                <button
                  key={zone.id}
                  type="button"
                  className="bal"
                  tabIndex={-1}
                  data-zone={zone.id}
                  data-s={zoneParts.length === 0 ? "off" : undefined}
                  // موضع البالون على الرسم قبل أن يعمل محرّك الرسم: نسبتان من مواصفات الهيكل
                  style={homeSpot(scene.balloons[zone.id])}
                >
                  <i>{zone.n}</i>
                </button>
              ))}
              <div className="scale-lb" style={homeSpot(scene.scaleLabel)}>
                <span>
                  <span className="num">1</span> متر
                </span>
              </div>
              <div className="plabel" hidden>
                <span />
              </div>
            </div>
          </div>
          <div className="dg-tools">
            <p className="dg-hint" aria-live="polite">
              {HINT.idle}
            </p>
            <div className="zoom" role="group" aria-label="تكبير الرسم">
              <button type="button" className="zreset" hidden>
                الرسم كامل
              </button>
              <button type="button" className="zbtn" aria-label="صغّر الرسم" disabled>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M6 12h12" />
                </svg>
              </button>
              <button type="button" className="zbtn" aria-label="كبّر الرسم">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M6 12h12M12 6v12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
        <div className="dg-side">
          <div className="zone-tabs" id={ZONES_ID} role="group" aria-label="نقاط المخطط">
            {zones.map(({ zone, parts: zoneParts }) =>
              zoneParts.length ? (
                <a key={zone.id} className="zone-tab" data-zone={zone.id} href={"#" + zoneAnchor(zone.id)}>
                  <ZoneTabBody zone={zone} count={zoneParts.length} />
                </a>
              ) : (
                <span key={zone.id} className="zone-tab" data-zone={zone.id}>
                  <ZoneTabBody zone={zone} count={0} />
                </span>
              ),
            )}
          </div>
          {/* قائمة قطع كل نقطة، تظهر حين يصلها رابط زر النقطة (:target) */}
          <div className="dg-static">
            {zones.map(({ zone, parts: zoneParts }) => {
              if (!zoneParts.length) return null;
              const bookHref = zoneBookingHref(zone);
              return (
                <section key={zone.id} className="dg-static-zone" id={zoneAnchor(zone.id)} aria-labelledby={zoneAnchor(zone.id) + "-title"}>
                  <div className="parts-head">
                    <a className="back" href={"#" + ZONES_ID}>
                      {BACK_ICON}
                      كل النقاط
                    </a>
                    <h3 id={zoneAnchor(zone.id) + "-title"}>{zone.name}</h3>
                  </div>
                  <ul className="dg-static-list">
                    {zoneParts.map((part) => (
                      <li key={part.key}>
                        <a href={partHrefBase + part.key}>{part.name}</a>
                      </li>
                    ))}
                  </ul>
                  {bookHref ? (
                    <div className="dg-book">
                      <a className={BOOK_BUTTON_CLASS} href={bookHref}>
                        {ZONE_BOOKING_LABEL}
                      </a>
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
