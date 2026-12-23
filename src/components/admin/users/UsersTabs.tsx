import { TabLinks } from "@/components/admin/kit/TabLinks";
import { adminHref } from "@/components/admin/shell/surface";

export type UsersTab = "staff" | "activity" | "performance";

/** أقسام المستخدمين والمراقبة (برومت v3.0 §5.9): المشرفون، وسجل النشاط، وأداء المشرفين. للقائد وحده */
export function UsersTabs({ current }: { current: UsersTab }) {
  return (
    <TabLinks
      label="أقسام المستخدمين"
      current={current}
      items={[
        { key: "staff", href: adminHref("/users"), label: "المشرفون والصلاحيات" },
        { key: "activity", href: adminHref("/users/activity"), label: "سجل النشاط" },
        { key: "performance", href: adminHref("/users/performance"), label: "أداء المشرفين" },
      ]}
    />
  );
}
