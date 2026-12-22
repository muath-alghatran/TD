"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { bellItemsAction, requestsVersionAction } from "@/lib/actions/admin/today";
import type { DbDriver } from "@/lib/db/exec/types";
import { useLiveChanges } from "@/lib/live/use-live";
import { createMemoryNotificationSource, type AdminNotificationSource } from "../shell/notifications";
import { NotificationBell } from "../shell/NotificationBell";
import { buildBellList, parseReadIds, serializeReadIds } from "./bell-model";

const READ_KEY = "td-adm-bell-read";
const SLOW_POLL_MS = 60_000;

/**
 * جرس التنبيهات الحي (برومت v3.0 §5.2): مصدر للعقد في src/components/admin/shell/notifications.ts. الطلب
 * الجديد يصل خلال ثوانٍ (Realtime على requests في Supabase، واستطلاع قصير محلياً)، وللقائد أيضاً طلب
 * التسعير وطلب الخصم. alert للأحداث بعد التحميل فقط (الصوت وتنبيه المتصفح يفعّلهما الموظف من الجرس)، ولا
 * يرنّ التذكير بين 22:00 و8:00. المقروء محفوظ على الجهاز. يوضع في layout اللوحة:
 *   notifications={<LiveBell driver={dbDriver()} />}
 */
export function LiveBell({ driver }: { driver: DbDriver }) {
  const memory = useMemo(() => createMemoryNotificationSource(), []);
  const known = useRef<Set<string> | null>(null);
  const read = useRef<Set<string> | null>(null);
  const firstSeen = useRef(new Map<string, string>());

  const persist = useCallback(() => {
    try {
      window.localStorage.setItem(READ_KEY, serializeReadIds(read.current ?? new Set()));
    } catch {
      // التخزين ممنوع: يبقى المقروء في الصفحة الحالية فقط
    }
  }, []);

  const apply = useCallback(
    (result: Awaited<ReturnType<typeof bellItemsAction>>, initial: boolean) => {
      if (read.current === null) {
        let raw: string | null = null;
        try {
          raw = window.localStorage.getItem(READ_KEY);
        } catch {
          raw = null;
        }
        read.current = parseReadIds(raw);
      }
      const nowIso = new Date().toISOString();
      for (const item of result.items) if (!firstSeen.current.has(item.id)) firstSeen.current.set(item.id, nowIso);
      const list = buildBellList({ items: result.items, known: initial ? null : known.current, read: read.current, firstSeen: firstSeen.current, quiet: result.quiet });
      known.current = new Set([...(known.current ?? []), ...result.items.map((i) => i.id)]);
      memory.replace(list);
    },
    [memory],
  );

  const load = useCallback(
    async (initial: boolean) => {
      try {
        apply(await bellItemsAction(), initial);
      } catch {
        // الجلسة أو الشبكة: المحاولة التالية في موعدها
      }
    },
    [apply],
  );

  useEffect(() => {
    void load(true);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load(false);
    }, SLOW_POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useLiveChanges({ driver, table: "requests", poll: requestsVersionAction, onChange: () => void load(false) });

  const source = useMemo<AdminNotificationSource>(
    () => ({
      subscribe: memory.subscribe,
      getSnapshot: memory.getSnapshot,
      getServerSnapshot: memory.getServerSnapshot,
      markRead(ids) {
        for (const id of ids) read.current?.add(id);
        persist();
        memory.markRead(ids);
      },
      markAllRead() {
        for (const n of memory.getSnapshot()) read.current?.add(n.id);
        persist();
        memory.markAllRead();
      },
    }),
    [memory, persist],
  );

  return <NotificationBell source={source} />;
}
