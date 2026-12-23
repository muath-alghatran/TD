"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useHydrated, useNow } from "@/lib/local-store";
import { AdminIcon } from "../kit/AdminIcon";
import { Popover } from "../kit/Popover";
import { formatClock, timeAgo } from "../kit/time";
import { useAdminHref } from "./AdminHref";
import {
  playChime,
  requestBrowserPermission,
  setAlertPrefs,
  showBrowserNotification,
  unlockAudio,
  useAlertPrefs,
  useBrowserNotificationsSupported,
  type AlertPrefs,
} from "./alerts";
import { freshAlerts, NO_NOTIFICATIONS, unreadCount, type AdminNotification, type AdminNotificationSource } from "./notifications";

const serverSnapshot = () => NO_NOTIFICATIONS;

/**
 * جرس التنبيهات في الشريط العلوي: عدّاد غير المقروء على الجرس، وقائمة بالأحدث أولاً، و«علّم الكل
 * مقروءاً»، وخياران على الجهاز (صوت، وتنبيه المتصفح بإذنه). التنبيه الجديد الذي alert فيه true يرن
 * ويُظهر تنبيه المتصفح (والصفحة في الخلفية)، وما كان في القائمة عند الفتح لا يرن.
 *
 *   <NotificationBell source={source} />   source: AdminNotificationSource (./notifications.ts)
 */
export function NotificationBell({ source, title = "التنبيهات" }: { source: AdminNotificationSource; title?: string }) {
  const list = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getServerSnapshot ?? serverSnapshot);
  const hydrated = useHydrated();
  const prefs = useAlertPrefs();
  const now = useNow();
  const href = useAdminHref();
  const router = useRouter();
  const seen = useRef<Set<string> | null>(null);
  const unread = unreadCount(list);

  useEffect(() => {
    if (!hydrated) return;
    if (seen.current === null) {
      seen.current = new Set(list.map((n) => n.id));
      return;
    }
    const fresh = freshAlerts(seen.current, list);
    for (const n of list) seen.current.add(n.id);
    if (fresh.length === 0) return;
    if (prefs.sound) playChime();
    if (prefs.browser && (document.visibilityState !== "visible" || !document.hasFocus())) {
      const first = fresh[0];
      const extra = fresh.length > 1 ? ` (+${fresh.length - 1})` : "";
      showBrowserNotification({ title: `${first.title}${extra}`, body: first.body, tag: first.id }, first.href ? () => router.push(href(first.href ?? "/")) : undefined);
    }
  }, [list, hydrated, prefs.sound, prefs.browser, router, href]);

  const label = unread > 0 ? `${title}: ${unread} غير مقروءة` : title;

  return (
    <Popover
      className="adm-bell"
      summaryClassName="icon-btn adm-bar-btn"
      label={label}
      summary={
        <>
          <AdminIcon name="bell" size={20} />
          {unread > 0 ? (
            <span className="adm-badge" aria-hidden="true">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </>
      }
    >
      {(close) => (
        <div className="adm-bell-panel">
          <div className="adm-pop-hd">
            <p className="adm-pop-title">{title}</p>
            {unread > 0 ? (
              <button type="button" className="btn btn-ghost adm-pop-link" onClick={() => void source.markAllRead()}>
                علّم الكل مقروءاً
              </button>
            ) : null}
          </div>
          {list.length === 0 ? (
            <p className="adm-bell-empty">ما فيه تنبيهات. الطلب الجديد والوعد المهدد والشحنة التي تحتاج مراجعة توصلك هنا أول بأول.</p>
          ) : (
            <ul className="adm-bell-list">
              {list.slice(0, 30).map((n) => (
                <li key={n.id}>
                  <BellItem
                    item={n}
                    when={now ? timeAgo(n.at, now) : formatClock(n.at)}
                    href={n.href ? href(n.href) : null}
                    onOpen={() => {
                      if (!n.read) void source.markRead([n.id]);
                      close();
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          <AlertSettings prefs={prefs} />
        </div>
      )}
    </Popover>
  );
}

function BellItem({ item, when, href, onOpen }: { item: AdminNotification; when: string; href: string | null; onOpen: () => void }) {
  const className = `adm-bell-item${item.read ? "" : " is-unread"}`;
  const body = (
    <>
      <span className="adm-bell-dot" aria-hidden="true" />
      <span className="adm-bell-text">
        <b>{item.title}</b>
        {item.body ? <span>{item.body}</span> : null}
        <time dateTime={item.at}>{when}</time>
        {item.read ? null : <span className="visually-hidden">غير مقروء</span>}
      </span>
    </>
  );
  return href ? (
    <Link href={href} className={className} onClick={onOpen}>
      {body}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onOpen}>
      {body}
    </button>
  );
}

function AlertSettings({ prefs }: { prefs: AlertPrefs }) {
  const supported = useBrowserNotificationsSupported();
  const [message, setMessage] = useState<string | null>(null);

  function toggleSound(on: boolean) {
    if (on) {
      unlockAudio();
      playChime();
    }
    setAlertPrefs({ ...prefs, sound: on });
  }

  async function toggleBrowser(on: boolean) {
    if (!on) {
      setAlertPrefs({ ...prefs, browser: false });
      setMessage(null);
      return;
    }
    const permission = await requestBrowserPermission();
    if (permission === "granted") {
      setAlertPrefs({ ...prefs, browser: true });
      setMessage(null);
      return;
    }
    setAlertPrefs({ ...prefs, browser: false });
    setMessage(
      permission === "denied"
        ? "المتصفح رافض التنبيهات لهذا الموقع. فعّلها من إعدادات الموقع في المتصفح ثم جرّب مرة ثانية."
        : "ما وصل إذن التنبيه. جرّب مرة ثانية واختر «سماح».",
    );
  }

  return (
    <fieldset className="adm-bell-prefs">
      <legend className="adm-pop-sub">عند وصول طلب جديد</legend>
      <label className="adm-check">
        <input type="checkbox" role="switch" checked={prefs.sound} onChange={(e) => toggleSound(e.target.checked)} />
        <AdminIcon name="volume" size={18} />
        <span>صوت تنبيه</span>
      </label>
      <label className="adm-check">
        <input type="checkbox" role="switch" checked={prefs.browser} disabled={!supported} onChange={(e) => void toggleBrowser(e.target.checked)} />
        <AdminIcon name="bell" size={18} />
        <span>تنبيه المتصفح</span>
      </label>
      {supported ? null : <p className="hint adm-bell-hint">تنبيه المتصفح غير متاح هنا. على الآيباد يشتغل بعد إضافة اللوحة إلى الشاشة الرئيسية.</p>}
      {message ? (
        <p className="hint adm-bell-hint" role="status">
          {message}
        </p>
      ) : null}
    </fieldset>
  );
}
