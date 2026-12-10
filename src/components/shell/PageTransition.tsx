import { ViewTransition, type ReactNode } from "react";

/**
 * انتقال الصفحات (docs/brief-v1.2.md §6): محتوى الصفحة يتلاشى خارجاً، والجديد يدخل بتلاشٍ وصعود
 * 10px خلال 240ms (الأصناف page-in و page-out في globals.css). يوضع في كل صفحة حول محتواها —
 * لا في layout.tsx، لأن الـlayout يبقى بين الصفحات فلا يدخل ولا يخرج. شريط التبويبات والشريط
 * العلوي TopBar يبقيان خارجه، وهما والرأس العلوي معزولة بأسمائها فلا تتحرك. المتصفح الذي لا
 * يدعم View Transitions ينتقل بلا حركة.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
