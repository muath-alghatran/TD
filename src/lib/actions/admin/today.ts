"use server";
/**
 * Server Actions شاشة «اليوم» والجرس (برومت v3.0 §5.2): نسخة جدول الطلبات للتحديث الحي المحلي
 * (useLiveChanges)، وقائمة تنبيهات الجرس. قراءتان فقط، وكل منهما تتحقق من جلسة الموظف بنفسها لأنها نقطة
 * نهاية عامة. لا كتابة هنا، فلا تحديث للموقع.
 */
import { unstable_rethrow } from "next/navigation";
import type { BellItem } from "@/components/admin/today/types";
import { loadBellItems, requestsVersionOf } from "@/lib/db/admin/today";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { requireStaff } from "@/lib/db/session";

/** نسخة نصية لجدول الطلبات كما يراه الموظف: أي اختلاف = تغيير */
export async function requestsVersionAction(): Promise<string> {
  try {
    const { db } = await requireStaff(undefined, { onFail: "throw" });
    return await requestsVersionOf(db);
  } catch (error) {
    unstable_rethrow(error);
    throw new Error(dbErrorText(toDbError(error)));
  }
}

/** تنبيهات الجرس: الطلبات الجديدة، والوعد المهدد، والتسعير والخصم للقائد. quiet = ساعات بلا تذكيرات */
export async function bellItemsAction(): Promise<{ items: BellItem[]; quiet: boolean }> {
  try {
    const { db, staff } = await requireStaff(undefined, { onFail: "throw" });
    return await loadBellItems(db, staff);
  } catch (error) {
    unstable_rethrow(error);
    throw new Error(dbErrorText(toDbError(error)));
  }
}
