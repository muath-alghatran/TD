/**
 * تنبيهات اللوحة (برومت v3.0 §5.1 و§5.2): الجرس في الشريط العلوي يأخذ قائمة تنبيهات من مصدر، ويعرض
 * عدّاد غير المقروء، ويرن ويطلق تنبيه المتصفح للتنبيه الجديد الذي يطلب ذلك (alert) إن فعّلهما الموظف.
 *
 * عقد المصدر لوكيل الطلبات (Realtime):
 *   - AdminNotificationSource بشكل useSyncExternalStore: subscribe وgetSnapshot (نفس المرجع ما لم
 *     تتغير القائمة)، وmarkRead وmarkAllRead.
 *   - يُبنى في مكوّن عميل (اشتراك Supabase Realtime على requests، أو قراءة دورية)، ويُمرَّر جرسه كاملاً
 *     إلى AdminShell: notifications={<LiveBell />} حيث LiveBell يرسم <NotificationBell source={…} />.
 *   - createMemoryNotificationSource أساس جاهز: push وreplace يبلغان المشتركين.
 *   - href مسار داخل اللوحة، والجرس يضيف البادئة. الوقت ISO.
 */

export type AdminNotificationKind =
  | "new_order"
  | "promise_risk"
  | "price_request"
  | "discount_request"
  | "shipment_review"
  | "return_damage"
  | "system";

export interface AdminNotification {
  id: string;
  kind: AdminNotificationKind;
  /** «طلب جديد TD-00042» */
  title: string;
  /** سطر ثانٍ قصير: «قطع، جازان» */
  body?: string | null;
  /** مسار داخل اللوحة */
  href?: string | null;
  /** ISO */
  at: string;
  read: boolean;
  /** يرن ويطلق تنبيه المتصفح حين يصل (الطلب الجديد، الوعد المهدد) */
  alert?: boolean;
}

export interface AdminNotificationSource {
  subscribe: (onChange: () => void) => () => void;
  /** الأحدث أولاً. نفس المرجع ما لم تتغير القائمة */
  getSnapshot: () => readonly AdminNotification[];
  /** لقطة العرض على الخادم والترطيب (الافتراضي قائمة فارغة) */
  getServerSnapshot?: () => readonly AdminNotification[];
  markRead: (ids: readonly string[]) => void | Promise<void>;
  markAllRead: () => void | Promise<void>;
}

export const NO_NOTIFICATIONS: readonly AdminNotification[] = Object.freeze([]);

export function unreadCount(list: readonly AdminNotification[]): number {
  let n = 0;
  for (const item of list) if (!item.read) n++;
  return n;
}

/** التنبيهات الجديدة التي ترن: alert وغير مقروءة ولم تُرَ قبل (seen يُحدَّث بعدها) */
export function freshAlerts(seen: ReadonlySet<string>, list: readonly AdminNotification[]): AdminNotification[] {
  return list.filter((item) => item.alert && !item.read && !seen.has(item.id));
}

function byNewest(a: AdminNotification, b: AdminNotification): number {
  return Date.parse(b.at) - Date.parse(a.at);
}

export interface MemoryNotificationSource extends AdminNotificationSource {
  /** يضيف تنبيهاً (أو يستبدل تنبيهاً بنفس المعرّف) */
  push: (item: AdminNotification) => void;
  /** يستبدل القائمة كلها (قراءة دورية من الخادم) */
  replace: (items: readonly AdminNotification[]) => void;
}

/** مصدر في الذاكرة: للاختبار، وأساس لمصدر Realtime */
export function createMemoryNotificationSource(initial: readonly AdminNotification[] = []): MemoryNotificationSource {
  let items: readonly AdminNotification[] = [...initial].sort(byNewest);
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((fn) => fn());
  const set = (next: readonly AdminNotification[]) => {
    items = next;
    emit();
  };
  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    getSnapshot: () => items,
    getServerSnapshot: () => NO_NOTIFICATIONS,
    markRead(ids) {
      const wanted = new Set(ids);
      if (!items.some((item) => wanted.has(item.id) && !item.read)) return;
      set(items.map((item) => (wanted.has(item.id) ? { ...item, read: true } : item)));
    },
    markAllRead() {
      if (!items.some((item) => !item.read)) return;
      set(items.map((item) => (item.read ? item : { ...item, read: true })));
    },
    push(item) {
      set([item, ...items.filter((x) => x.id !== item.id)].sort(byNewest));
    },
    replace(next) {
      set([...next].sort(byNewest));
    },
  };
}
