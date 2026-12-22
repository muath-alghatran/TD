"use client";

import { useRouter } from "next/navigation";
import { requestsVersionAction } from "@/lib/actions/admin/today";
import type { DbDriver } from "@/lib/db/exec/types";
import { useLiveChanges } from "@/lib/live/use-live";

/**
 * يجعل صفحة «اليوم» حيّة (برومت v3.0 §5.2): أي تغيير في جدول الطلبات يعيد رسم الصفحة من الخادم خلال
 * ثوانٍ (Realtime في Supabase، واستطلاع قصير محلياً)، فالطلب الجديد يظهر بعداده بلا إعادة تحميل.
 * لا يرسم شيئاً. driver من dbDriver() في مكوّن الخادم.
 */
export function TodayLive({ driver }: { driver: DbDriver }) {
  const router = useRouter();
  useLiveChanges({ driver, table: "requests", poll: requestsVersionAction, onChange: () => router.refresh() });
  return null;
}
