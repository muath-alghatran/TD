/**
 * العروض المحفوظة على الجهاز (برومت v3.0 §5.1): فلاتر جدول باسم يختاره الموظف، في localStorage بمفتاح
 * لكل جدول. دوال صافية تأخذ التخزين معاملاً (تُختبر بتخزين وهمي)، وDataTable يقرؤها بخطاف. جدول
 * saved_views في القاعدة (الخطة 2.8) بديل لاحق بنفس الشكل: {name, filters}.
 */

export interface SavedView<S> {
  id: string;
  name: string;
  state: S;
  /** ISO */
  created_at: string;
}

/** ما يلزم من Storage (localStorage أو بديل الاختبار) */
export interface ViewStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const VIEWS_EVENT = "td-adm-views";
export const MAX_VIEW_NAME = 40;
export const MAX_VIEWS = 12;

export function viewsKey(tableId: string): string {
  return `td-adm-views:${tableId}`;
}

function isView(value: unknown): value is SavedView<unknown> {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && typeof v.name === "string" && typeof v.created_at === "string" && "state" in v;
}

/** القائمة المحفوظة، والتالف منها يُهمل بلا خطأ */
export function parseViews<S>(raw: string | null): SavedView<S>[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? (data.filter(isView) as SavedView<S>[]) : [];
  } catch {
    return [];
  }
}

export function readViews<S>(storage: ViewStorage | null | undefined, tableId: string): SavedView<S>[] {
  if (!storage) return [];
  try {
    return parseViews<S>(storage.getItem(viewsKey(tableId)));
  } catch {
    return [];
  }
}

/** يرجع false إن تعذّر الحفظ (تصفح خاص، أو امتلاء التخزين) */
export function writeViews<S>(storage: ViewStorage | null | undefined, tableId: string, views: readonly SavedView<S>[]): boolean {
  if (!storage) return false;
  try {
    storage.setItem(viewsKey(tableId), JSON.stringify(views));
    return true;
  } catch {
    return false;
  }
}

export function cleanViewName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_VIEW_NAME);
}

/** يضيف عرضاً (الاسم نفسه يستبدل القديم)، والأحدث أولاً، وحتى MAX_VIEWS */
export function addView<S>(views: readonly SavedView<S>[], input: { id: string; name: string; state: S; now: string }): SavedView<S>[] {
  const name = cleanViewName(input.name);
  if (!name) return [...views];
  const rest = views.filter((v) => v.name !== name);
  return [{ id: input.id, name, state: input.state, created_at: input.now }, ...rest].slice(0, MAX_VIEWS);
}

export function removeView<S>(views: readonly SavedView<S>[], id: string): SavedView<S>[] {
  return views.filter((v) => v.id !== id);
}
