import { TabLinks } from "@/components/admin/kit/TabLinks";
import { adminHref } from "@/components/admin/shell/surface";

export type ContentTab = "faq" | "tow" | "templates" | "policies" | "media" | "history";

/** أقسام المحتوى (برومت v3.0 §5.6): الأسئلة، ونصوص السطحة، وقوالب الرسائل، والسياسات، والصور، وسجل النسخ */
export function ContentTabs({ current }: { current: ContentTab }) {
  return (
    <TabLinks
      label="أقسام المحتوى"
      current={current}
      items={[
        { key: "faq", href: adminHref("/content"), label: "الأسئلة الشائعة" },
        { key: "tow", href: adminHref("/content/tow"), label: "نصوص السطحة" },
        { key: "templates", href: adminHref("/content/templates"), label: "قوالب الرسائل" },
        { key: "policies", href: adminHref("/content/policies"), label: "السياسات" },
        { key: "media", href: adminHref("/content/media"), label: "مكتبة الصور" },
        { key: "history", href: adminHref("/content/history"), label: "سجل التعديلات" },
      ]}
    />
  );
}
