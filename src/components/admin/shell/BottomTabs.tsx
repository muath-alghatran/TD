"use client";

import Link from "next/link";
import { useId } from "react";
import { AdminIcon } from "../kit/AdminIcon";
import { Dialog } from "../kit/Dialog";
import { useAdminHref } from "./AdminHref";
import { splitTabs, type AdminSection, type AdminSectionKey } from "./sections";

/**
 * الشريط السفلي الثابت على الجوال (تحت 768): اليوم والطلبات والمواعيد ثم «المزيد»، بنفس منطق TabBar
 * في الموقع (أصناف .tab والخط فوق الحالي)، ويقرأ --vv-shift من قاعدة globals.css (.adm-tabbar). ما
 * ليس للموظف لا يظهر، و«المزيد» يفتح ورقة ببقية أقسامه.
 */
export function BottomTabs({
  sections,
  activeKey,
  moreOpen,
  onOpenMore,
}: {
  sections: readonly AdminSection[];
  activeKey: AdminSectionKey | null;
  moreOpen: boolean;
  onOpenMore: () => void;
}) {
  const href = useAdminHref();
  const { tabs, more } = splitTabs(sections);
  const moreActive = more.some((s) => s.key === activeKey);
  return (
    <nav className="adm-tabbar" aria-label="التنقل في اللوحة">
      <div className="adm-tabbar-in">
        {tabs.map((section) => (
          <Link key={section.key} href={href(section.path)} className="tab" aria-current={section.key === activeKey ? "page" : undefined}>
            <AdminIcon name={section.icon} size={22} />
            {section.label}
          </Link>
        ))}
        {more.length > 0 ? (
          <button type="button" className="tab adm-tab-more" aria-haspopup="dialog" aria-expanded={moreOpen} data-active={moreActive ? "" : undefined} onClick={onOpenMore}>
            <AdminIcon name="ellipsis" size={22} />
            المزيد
            {moreActive ? <span className="visually-hidden">، فيه القسم الحالي</span> : null}
          </button>
        ) : null}
      </div>
    </nav>
  );
}

/** ورقة «المزيد»: بقية أقسام الموظف بأسمائها وأسطرها */
export function MoreSheet({
  open,
  onClose,
  sections,
  activeKey,
}: {
  open: boolean;
  onClose: () => void;
  sections: readonly AdminSection[];
  activeKey: AdminSectionKey | null;
}) {
  const titleId = useId();
  const href = useAdminHref();
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} variant="sheet">
      <div className="adm-sheet-hd">
        <h2 id={titleId} className="adm-sheet-title">
          المزيد
        </h2>
        <button type="button" className="icon-btn" aria-label="أغلق" onClick={onClose} data-autofocus>
          <AdminIcon name="x" size={18} />
        </button>
      </div>
      <ul className="adm-sheet-list">
        {sections.map((section) => (
          <li key={section.key}>
            <Link href={href(section.path)} className="adm-sheet-link" aria-current={section.key === activeKey ? "page" : undefined} onClick={onClose}>
              <span className="tile-ic" aria-hidden="true">
                <AdminIcon name={section.icon} size={20} strokeWidth={1.75} />
              </span>
              <span className="adm-sheet-text">
                <b>{section.label}</b>
                <span>{section.summary}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
