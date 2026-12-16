"use client";
/**
 * التحديث الحي لجدول (برومت v3.0 §5.2 و§6: الطلب الجديد يظهر في اللوحة خلال ثوانٍ، وتغيير المرحلة
 * يظهر في «طلباتي»):
 * - Supabase: اشتراك Realtime على تغييرات الجدول (RLS تقصر الصفوف على من يحق له)، ومعه استطلاع بطيء
 *   احتياطاً إن لم يُفعَّل Realtime في المشروع.
 * - المحلي (PGlite): استطلاع قصير لـ poll()، وهو Server Action يرجع «نسخة» نصية (مثل أحدث updated_at
 *   مع العدد)، وأي اختلاف عن السابقة = تغيير.
 * يتوقف والصفحة مخفية ويستأنف بفحص فوري حين تظهر. onChange يُستدعى بعد أي تغيير (مثلاً router.refresh()).
 *
 * الاستعمال:
 *   useLiveChanges({ driver, table: "requests", poll: requestsVersion, onChange: () => router.refresh() })
 * driver يمرره مكوّن الخادم من dbDriver() في src/lib/db/driver.ts.
 */
import { useEffect, useRef } from "react";
import type { DbDriver } from "@/lib/db/exec/types";
import { browserSupabase } from "./browser-client";

export interface LiveOptions {
  driver: DbDriver;
  /** جدول منشور في Realtime (supabase_realtime) */
  table: string;
  /** مرشح Realtime بصيغة PostgREST، مثل `customer_id=eq.<uuid>` */
  filter?: string;
  /** Server Action يرجع نسخة نصية للجدول كما يراه المستخدم */
  poll: () => Promise<string>;
  onChange: () => void;
  /** فترة الاستطلاع المحلي بالملي ثانية (الافتراضي 4000) */
  intervalMs?: number;
  /** الاستطلاع الاحتياطي مع Realtime (الافتراضي 30000) */
  fallbackMs?: number;
  enabled?: boolean;
}

export function useLiveChanges({ driver, table, filter, poll, onChange, intervalMs = 4000, fallbackMs = 30000, enabled = true }: LiveOptions): void {
  const onChangeRef = useRef(onChange);
  const pollRef = useRef(poll);
  useEffect(() => {
    onChangeRef.current = onChange;
    pollRef.current = poll;
  });

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let last: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const realtime = driver === "supabase" ? browserSupabase() : null;
    const period = realtime ? fallbackMs : intervalMs;

    const check = async () => {
      if (stopped || document.visibilityState === "hidden") return;
      try {
        const version = await pollRef.current();
        if (stopped) return;
        if (last !== null && version !== last) onChangeRef.current();
        last = version;
      } catch {
        // الشبكة أو الجلسة: المحاولة التالية في موعدها
      }
    };
    const loop = () => {
      timer = setTimeout(async () => {
        await check();
        if (!stopped) loop();
      }, period);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };

    void check();
    loop();
    document.addEventListener("visibilitychange", onVisible);

    const channel = realtime
      ?.channel(`live:${table}:${filter ?? "all"}`)
      .on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, () => {
        if (!stopped) onChangeRef.current();
      })
      .subscribe();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) void realtime?.removeChannel(channel);
    };
  }, [driver, table, filter, intervalMs, fallbackMs, enabled]);
}
