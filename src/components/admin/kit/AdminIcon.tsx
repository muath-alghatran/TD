import type { ReactElement } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

/**
 * أيقونات اللوحة: كل أيقونات الموقع (src/components/ui/Icon.tsx) ومعها ما تحتاجه اللوحة وحدها،
 * من مكتبة Lucide نفسها (رخصة ISC) وبنفس السماكة واللون (currentColor). يُعرض كخادم أو عميل.
 *
 *   <AdminIcon name="lock" />                     زخرفية (aria-hidden)
 *   <AdminIcon name="lock" label="ثابت من القائد" /> لها معنى لا يظهر نصاً بجانبها (role="img")
 */
const EXTRA = {
  lock: (
    <>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  userCog: (
    <>
      <circle cx="18" cy="15" r="3" />
      <circle cx="9" cy="7" r="4" />
      <path d="M10 15H6a4 4 0 0 0-4 4v2m19.7-4.6-.9-.3m-5.6-2.2-.9-.3m2.3 5 .3-.9m2.2-6.5.3-.9m.2 7.4-.4-1m-2.4-5.4-.4-1m-2.1 5.3 1-.4m5.4-2.8 1-.4" />
    </>
  ),
  barChart: <path d="M3 3v16a2 2 0 0 0 2 2h16M18 17V9m-5 8V5M8 17v-3" />,
  ellipsis: (
    <>
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </>
  ),
  /* القائمة الجانبية على يمين الشاشة (RTL): «اطوِ» يدفعها لحافتها، و«افرد» يسحبها للداخل */
  panelCollapse: (
    <>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M15 3v18M8 9l3 3-3 3" />
    </>
  ),
  panelExpand: (
    <>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M15 3v18m-5-6-3-3 3-3" />
    </>
  ),
  bookmark: <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />,
  arrowUpDown: <path d="m21 16-4 4-4-4m4 4V4M3 8l4-4 4 4M7 4v16" />,
  chevronUp: <path d="m18 15-6-6-6 6" />,
  externalLink: <path d="M15 3h6v6m-11 5L21 3m-3 10v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />,
  volume: (
    <>
      <path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z" />
      <path d="M16 9a5 5 0 0 1 0 6m3.4 3.4a9 9 0 0 0 0-12.8" />
    </>
  ),
  inbox: (
    <>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </>
  ),
} satisfies Record<string, ReactElement>;

export type AdminExtraIconName = keyof typeof EXTRA;
export type AdminIconName = IconName | AdminExtraIconName;

function isExtra(name: AdminIconName): name is AdminExtraIconName {
  return Object.prototype.hasOwnProperty.call(EXTRA, name);
}

export function AdminIcon({
  name,
  size = 20,
  className,
  strokeWidth = 1.5,
  label,
}: {
  name: AdminIconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
  /** نص بديل حين تحمل الأيقونة معنى لا يظهر بجانبها نصاً */
  label?: string;
}) {
  if (!isExtra(name)) return <Icon name={name} size={size} className={className} strokeWidth={strokeWidth} label={label} />;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {EXTRA[name]}
    </svg>
  );
}
