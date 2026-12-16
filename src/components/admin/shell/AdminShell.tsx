"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ToastProvider } from "../kit/Toast";
import { AdminHrefProvider } from "./AdminHref";
import { AdminTopBar } from "./AdminTopBar";
import { BottomTabs, MoreSheet } from "./BottomTabs";
import { CommandPalette } from "./CommandPalette";
import { stripAdminBase, type AdminBase } from "./href";
import { navPrefCookie, type NavPref } from "./nav-pref";
import { NotificationBell } from "./NotificationBell";
import { createMemoryNotificationSource } from "./notifications";
import type { AdminSearchSource } from "./search";
import { activeSectionKey, splitTabs, type AdminSection, type ShellStaff } from "./sections";
import { Sidebar } from "./Sidebar";

export interface AdminShellProps {
  staff: ShellStaff;
  /** أقسام الموظف بعد تصفية الصلاحيات في الخادم (visibleSections) */
  sections: readonly AdminSection[];
  /** البادئة حسب السطح (adminBase() في الخادم) */
  base: AdminBase;
  /** حالة القائمة الجانبية من الكوكي */
  navPref: NavPref;
  /** مصادر البحث الشامل (Server Actions)، بعد مزوّد الأقسام المدمج */
  searchSources?: readonly AdminSearchSource[];
  /** الجرس بمصدره (<NotificationBell source={…} />)، والافتراضي جرس بلا تنبيهات */
  notifications?: ReactNode;
  /** Server Action للخروج */
  signOut?: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
}

const NO_SOURCES: readonly AdminSearchSource[] = [];
const EMPTY_BELL_SOURCE = createMemoryNotificationSource();

function useWide(): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const media = window.matchMedia("(min-width: 1024px)");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  // على الخادم: كمبيوتر (القائمة مفرودة)، وCSS يقرر العرض الفعلي قبل الترطيب
  return useSyncExternalStore(subscribe, () => window.matchMedia("(min-width: 1024px)").matches, () => true);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(target.type);
  return false;
}

/**
 * هيكل لوحة التحكم (برومت v3.0 §5.1): القائمة الجانبية (768 فأكثر) أو الشريط السفلي (الجوال)، والشريط
 * العلوي بالبحث الشامل والجرس وقائمة المستخدم، وmain واحد للمحتوى. يضعه src/app/admin/(panel)/layout.tsx
 * مرة واحدة، ويبقى بين الصفحات. يوفر لكل ما تحته useAdminHref وuseToast.
 *
 * الاختصارات: «/» (خارج حقول الكتابة) وCtrl+K أو Cmd+K يفتحان البحث، وCtrl+K يغلقه أيضاً. على لوحة
 * المفاتيح العربية يُقرأ الزر نفسه (Slash وKeyK) لا الحرف.
 */
export function AdminShell({ staff, sections, base, navPref, searchSources = NO_SOURCES, notifications, signOut, children }: AdminShellProps) {
  const pathname = usePathname();
  const activeKey = activeSectionKey(stripAdminBase(pathname), sections);
  const wide = useWide();
  const [pref, setPref] = useState<NavPref>(navPref);
  const [searchOpen, setSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const collapsed = pref === "collapsed" || (pref === "auto" && !wide);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey) return;
      const modK = (e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "k" || e.code === "KeyK");
      const slash = !e.ctrlKey && !e.metaKey && (e.key === "/" || (e.code === "Slash" && !e.shiftKey)) && !isTypingTarget(e.target);
      if (!modK && !slash) return;
      // نافذة أخرى مفتوحة (تأكيد مثلاً): لا تُفتح فوقها
      const other = document.querySelector("dialog[open]:not(.adm-cmd-dlg)");
      if (other) return;
      e.preventDefault();
      setMoreOpen(false);
      if (modK) setSearchOpen((open) => !open);
      else setSearchOpen(true);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function toggleNav() {
    const next = collapsed ? "expanded" : "collapsed";
    setPref(next);
    document.cookie = navPrefCookie(next);
  }

  return (
    <AdminHrefProvider base={base}>
      <ToastProvider>
        <div className="adm-app" data-nav={pref}>
          <Sidebar sections={sections} activeKey={activeKey} />
          <div className="adm-col">
            <AdminTopBar
              collapsed={collapsed}
              onToggleNav={toggleNav}
              onOpenSearch={() => setSearchOpen(true)}
              searchOpen={searchOpen}
              bell={notifications ?? <NotificationBell source={EMPTY_BELL_SOURCE} />}
              staff={staff}
              signOut={signOut}
            />
            <main id="main" className="adm-main" tabIndex={-1}>
              {children}
            </main>
          </div>
          <BottomTabs sections={sections} activeKey={activeKey} moreOpen={moreOpen} onOpenMore={() => setMoreOpen(true)} />
        </div>
        <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} sections={splitTabs(sections).more} activeKey={activeKey} />
        <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} sections={sections} sources={searchSources} />
      </ToastProvider>
    </AdminHrefProvider>
  );
}
