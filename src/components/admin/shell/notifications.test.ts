import { describe, expect, it, vi } from "vitest";
import { createMemoryNotificationSource, freshAlerts, NO_NOTIFICATIONS, unreadCount, type AdminNotification } from "./notifications";

function note(id: string, at: string, extra: Partial<AdminNotification> = {}): AdminNotification {
  return { id, kind: "new_order", title: `طلب جديد ${id}`, at, read: false, ...extra };
}

describe("مصدر التنبيهات في الذاكرة", () => {
  it("الأحدث أولاً، ونفس المرجع ما لم تتغير القائمة", () => {
    const source = createMemoryNotificationSource([note("a", "2026-12-16T08:00:00Z"), note("b", "2026-12-16T09:00:00Z")]);
    const first = source.getSnapshot();
    expect(first.map((n) => n.id)).toEqual(["b", "a"]);
    expect(source.getSnapshot()).toBe(first);
    expect(source.getServerSnapshot?.()).toBe(NO_NOTIFICATIONS);
  });

  it("push يبلغ المشتركين ويستبدل نفس المعرّف، وreplace يستبدل الكل", () => {
    const source = createMemoryNotificationSource();
    const onChange = vi.fn();
    const off = source.subscribe(onChange);
    source.push(note("a", "2026-12-16T08:00:00Z"));
    source.push(note("a", "2026-12-16T08:05:00Z", { title: "محدّث" }));
    expect(source.getSnapshot()).toHaveLength(1);
    expect(source.getSnapshot()[0].title).toBe("محدّث");
    source.replace([note("x", "2026-12-16T07:00:00Z"), note("y", "2026-12-16T10:00:00Z")]);
    expect(source.getSnapshot().map((n) => n.id)).toEqual(["y", "x"]);
    expect(onChange).toHaveBeenCalledTimes(3);
    off();
    source.push(note("z", "2026-12-16T11:00:00Z"));
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("markRead وmarkAllRead، وبلا تغيير لا إبلاغ", () => {
    const source = createMemoryNotificationSource([note("a", "2026-12-16T08:00:00Z"), note("b", "2026-12-16T09:00:00Z")]);
    const onChange = vi.fn();
    source.subscribe(onChange);
    void source.markRead(["a"]);
    expect(unreadCount(source.getSnapshot())).toBe(1);
    void source.markRead(["a"]);
    expect(onChange).toHaveBeenCalledTimes(1);
    void source.markAllRead();
    expect(unreadCount(source.getSnapshot())).toBe(0);
    void source.markAllRead();
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});

describe("ما يرن من الجديد", () => {
  it("alert وغير مقروء ولم يُرَ قبل فقط", () => {
    const list = [
      note("a", "2026-12-16T08:00:00Z", { alert: true }),
      note("b", "2026-12-16T08:00:00Z", { alert: true, read: true }),
      note("c", "2026-12-16T08:00:00Z"),
      note("d", "2026-12-16T08:00:00Z", { alert: true }),
    ];
    expect(freshAlerts(new Set(["d"]), list).map((n) => n.id)).toEqual(["a"]);
  });
});
