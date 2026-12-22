"use client";

import { useRouter } from "next/navigation";
import { ordersVersion } from "@/lib/actions/admin/orders";
import type { DbDriver } from "@/lib/db/exec/types";
import { useLiveChanges } from "@/lib/live/use-live";

/** يحدّث صفحة الطلب حين يتغير أي طلب (Realtime في Supabase، واستطلاع قصير محلياً). لا يرسم شيئاً */
export function OrderLive({ driver }: { driver: DbDriver }) {
  const router = useRouter();
  useLiveChanges({
    driver,
    table: "requests",
    poll: ordersVersion,
    onChange: () => router.refresh(),
  });
  return null;
}
