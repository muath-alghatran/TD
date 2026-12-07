/**
 * قواعد حالة المخطط: نقل stateCss من النموذج المرجعي (docs/design/v2/vehicle-diagram.html).
 * الحالة ثلاث سمات على الجذر: data-layer و data-zone و data-part، وكل التلوين CSS يقرأها،
 * فلا لون يُكتب من JavaScript. القواعد تتولد من جدولي الطبقات والنقاط حتى لا تُكتب باليد.
 */
import { DIAGRAM_LAYERS, DIAGRAM_ZONES } from "./zones";

/** root محدد جذر المخطط. القيمة الافتراضية تعطي نص المرجع حرفياً */
export function diagramStateCss(root = ".tdd"): string {
  const live = "{--c:var(--live);--w:1.5px;--f:16%;opacity:1}";
  let css = "";
  DIAGRAM_LAYERS.forEach((l) => {
    if (l.id === "all") return;
    const s = root + '[data-layer="' + l.id + '"]';
    css += s + ":not([data-zone]) .sys-" + l.id + live + s + ":not([data-zone]) .f-" + l.id + "{display:block}" +
      s + ' .lead:not([data-layer="' + l.id + '"]){opacity:.2}' + s + ' .lead[data-layer="' + l.id + '"] path,' + s + ' .lead[data-layer="' + l.id + '"] circle{stroke:var(--live)}';
  });
  DIAGRAM_ZONES.forEach((z) => {
    const s = root + '[data-zone="' + z.id + '"]', c = ' .cmp[data-zone="' + z.id + '"]';
    css += s + c + live + s + "[data-part]" + c + "{opacity:.6}";
    z.parts.forEach((p) => { css += s + '[data-part="' + p + '"]' + c + '[data-part="' + p + '"]{--w:2px;--f:30%;opacity:1}'; });
  });
  return css;
}
