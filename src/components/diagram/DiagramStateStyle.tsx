import { diagramStateCss } from "@/lib/diagram/state-css";

/** قواعد التلوين: تقرأ data-layer و data-zone و data-part على جذر المخطط (.tdd). لا لون يُكتب من JavaScript */
const STATE_CSS = diagramStateCss(".tdd");

/** أسبقية أوراق المخطط بين أوراق الصفحة التي يرتبها React */
export const DIAGRAM_STYLE_PRECEDENCE = "td-diagram";

/**
 * ورقة قواعد حالة المخطط. React يرفعها إلى رأس الصفحة ويضعها مرة واحدة بمفتاحها (href) مهما تعدد من
 * يطلبها: المخطط التفاعلي ورسم «مكانها في السيارة» يطلبانها معاً.
 */
export function DiagramStateStyle() {
  return (
    <style href="td-diagram-state" precedence={DIAGRAM_STYLE_PRECEDENCE}>
      {STATE_CSS}
    </style>
  );
}
