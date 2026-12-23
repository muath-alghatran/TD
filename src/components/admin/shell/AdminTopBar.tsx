"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Shield } from "@/components/brand/Brand";
import { AdminIcon } from "../kit/AdminIcon";
import { useAdminHref } from "./AdminHref";
import { AdminUserMenu } from "./AdminUserMenu";
import type { ShellStaff } from "./sections";

/**
 * الشريط العلوي للوحة (لاصق أعلى عمود المحتوى، فلا يحتاج --vv-shift): زر طي القائمة (من 768) أو
 * الشعار (الجوال)، ثم خانة البحث الشامل (زر يفتح لوحة البحث، وعليه اختصاره «/»)، ثم الجرس وقائمة
 * المستخدم. على الجوال خانة البحث زر أيقونة واسمه باقٍ لقارئ الشاشة.
 */
export function AdminTopBar({
  collapsed,
  onToggleNav,
  onOpenSearch,
  searchOpen,
  bell,
  staff,
  signOut,
}: {
  collapsed: boolean;
  onToggleNav: () => void;
  onOpenSearch: () => void;
  searchOpen: boolean;
  bell: ReactNode;
  staff: Pick<ShellStaff, "display_name" | "username" | "role">;
  signOut?: (formData: FormData) => void | Promise<void>;
}) {
  const href = useAdminHref();
  return (
    <header className="adm-bar">
      <div className="adm-bar-in">
        <button
          type="button"
          className="icon-btn adm-bar-btn adm-nav-toggle"
          aria-controls="adm-rail"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "افرد القائمة" : "اطوِ القائمة"}
          title={collapsed ? "افرد القائمة" : "اطوِ القائمة"}
          onClick={onToggleNav}
        >
          <AdminIcon name={collapsed ? "panelExpand" : "panelCollapse"} size={20} />
        </button>
        <Link href={href("/")} className="adm-bar-brand">
          <Shield size={26} />
          <span>لوحة التحكم</span>
        </Link>
        <button type="button" className="adm-search-btn" aria-haspopup="dialog" aria-expanded={searchOpen} aria-keyshortcuts="/ Control+K" onClick={onOpenSearch}>
          <AdminIcon name="search" size={18} />
          <span className="adm-search-ph">ابحث برمز الطلب أو الجوال أو رقم التتبع أو القطعة</span>
          <kbd className="adm-kbd" aria-hidden="true">
            /
          </kbd>
        </button>
        <div className="adm-bar-tools">
          {bell}
          <AdminUserMenu staff={staff} signOut={signOut} />
        </div>
      </div>
    </header>
  );
}
