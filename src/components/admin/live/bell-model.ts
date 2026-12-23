/**
 * تحويل تنبيهات الخادم (BellItem) إلى تنبيهات الجرس (AdminNotification): دوال صافية.
 * - alert (يرن ويطلق تنبيه المتصفح) للأحداث الجديدة بعد التحميل فقط، فاللقطة الأولى كلها alert=false.
 * - في الساعات الهادئة (quiet_hours: لا تذكير بين 22:00 و8:00) لا يرن إلا الطلب الجديد وطلب التسعير
 *   والخصم؛ التذكيرات (وعد مهدد، مراجعة شحنة، إرجاع) تظهر في القائمة بلا صوت.
 */
import type { AdminNotification } from "../shell/notifications";
import type { BellItem } from "../today/types";

const REMINDER_KINDS: readonly BellItem["kind"][] = ["promise_risk", "shipment_review", "return_damage"];

export interface BellBuildInput {
  items: readonly BellItem[];
  /** معرّفات رأيناها في اللقطات السابقة (فارغة قبل اللقطة الأولى) */
  known: ReadonlySet<string> | null;
  /** معرّفات قُرئت (محفوظة على الجهاز) */
  read: ReadonlySet<string>;
  /** وقت أول ظهور لكل معرّف (للتنبيهات التي لا وقت لها في الخادم) */
  firstSeen: ReadonlyMap<string, string>;
  quiet: boolean;
}

export function buildBellList({ items, known, read, firstSeen, quiet }: BellBuildInput): AdminNotification[] {
  return items.map((item) => {
    const isNew = known !== null && !known.has(item.id);
    const reminder = REMINDER_KINDS.includes(item.kind);
    return {
      id: item.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      href: item.href,
      at: item.kind === "new_order" ? item.at : (firstSeen.get(item.id) ?? item.at),
      read: read.has(item.id),
      alert: isNew && !(quiet && reminder),
    };
  });
}

/** المعرّفات المقروءة المحفوظة: نص JSON لمصفوفة. التالف أو الناقص = لا شيء مقروء */
export function parseReadIds(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const value: unknown = JSON.parse(raw);
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

/** أحدث 300 معرّف فقط، حتى لا تنمو القائمة بلا حد */
export function serializeReadIds(ids: ReadonlySet<string>): string {
  return JSON.stringify([...ids].slice(-300));
}
