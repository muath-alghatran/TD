"use client";

import Link from "next/link";
import { Shield } from "@/components/brand/Brand";
import { AdminIcon } from "../kit/AdminIcon";
import { useAdminHref } from "./AdminHref";
import type { AdminSection, AdminSectionKey } from "./sections";

/**
 * القائمة الجانبية (الآيباد والكمبيوتر، من 768): الشعار رابطاً لـ«اليوم»، ثم أقسام الموظف بترتيبها،
 * والقسم الحالي aria-current="page". تنطوي لأيقونات فقط بزر الشريط العلوي، وعرضها رمز --adm-rail-w؛
 * والنصوص تبقى لقارئ الشاشة (استعلام حاوية في admin.css). تحت 768 لا تظهر والشريط السفلي مكانها.
 */
export function Sidebar({ sections, activeKey }: { sections: readonly AdminSection[]; activeKey: AdminSectionKey | null }) {
  const href = useAdminHref();
  const primary = sections.filter((s) => !s.secondary);
  const secondary = sections.filter((s) => s.secondary);
  return (
    <div className="adm-rail" id="adm-rail">
      <Link href={href("/")} className="adm-brand">
        <Shield size={30} />
        <span className="adm-rail-text adm-brand-text">
          <b>ترست درايف</b>
          <span>لوحة التحكم</span>
        </span>
      </Link>
      <nav className="adm-rail-nav" aria-label="أقسام لوحة التحكم">
        <ul className="adm-rail-list">
          {primary.map((section) => (
            <RailLink key={section.key} section={section} active={section.key === activeKey} href={href(section.path)} />
          ))}
        </ul>
        {secondary.length > 0 ? (
          <ul className="adm-rail-list is-secondary">
            {secondary.map((section) => (
              <RailLink key={section.key} section={section} active={section.key === activeKey} href={href(section.path)} />
            ))}
          </ul>
        ) : null}
      </nav>
    </div>
  );
}

function RailLink({ section, active, href }: { section: AdminSection; active: boolean; href: string }) {
  return (
    <li>
      <Link href={href} className="adm-rail-link" aria-current={active ? "page" : undefined} title={section.label}>
        <AdminIcon name={section.icon} size={22} strokeWidth={1.75} />
        <span className="adm-rail-text">{section.label}</span>
      </Link>
    </li>
  );
}
