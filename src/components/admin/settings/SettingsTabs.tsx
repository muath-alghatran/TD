import { TabLinks } from "../kit/TabLinks";
import { adminHref } from "../shell/surface";

export const SETTINGS_TABS = [
  { key: "center", label: "المركز والدوام" },
  { key: "booking", label: "الحجز والمهل" },
  { key: "delivery", label: "التوصيل والشحن" },
  { key: "tax", label: "الضريبة" },
  { key: "alerts", label: "التنبيهات" },
] as const;

export type SettingsTabKey = (typeof SETTINGS_TABS)[number]["key"];

export function settingsTabOf(value: string | string[] | undefined): SettingsTabKey {
  const v = Array.isArray(value) ? value[0] : value;
  return SETTINGS_TABS.find((t) => t.key === v)?.key ?? "center";
}

/** تبويبات الإعدادات: روابط ?tab= تبقى بلا JavaScript */
export function SettingsTabs({ current }: { current: SettingsTabKey }) {
  return (
    <div className="adm-pr-tabs">
      <TabLinks
        label="أقسام الإعدادات"
        current={current}
        items={SETTINGS_TABS.map((t) => ({ key: t.key, href: `${adminHref("/settings")}?tab=${t.key}`, label: t.label }))}
      />
    </div>
  );
}
