import "server-only";
/**
 * قراءات شاشات المستخدمين والمراقبة في لوحة التحكم (برومت v3.0 §5.9) بجلسة القائد: المشرفون بصلاحياتهم،
 * وسجل النشاط (activity_log، القراءة للقائد وحده بـRLS) بفلاتره، وجلسات الموظف ومرات دخوله، وأداء
 * المشرفين (دالة تجميع للقائد). كلمة المرور المؤقتة تتولد هنا بمولّد التشفير وتُرجَع لمن طلبها مرة واحدة،
 * ولا تدخل أي سجل ولا جدول.
 */
import { randomInt } from "node:crypto";
import { summarizePerformance, type StaffPerformance } from "@/components/admin/users/performance";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import { sanitizeGrants, type GrantablePermission } from "@/lib/domain/permissions";
import { addCalendarDays } from "@/lib/domain/working-hours";
import { ACTIVITY_PAGE_SIZE, type ActivityFilters } from "@/lib/validation/admin/users";
import { eq, gte, inList, lt, type Executor, type Filter } from "../exec/types";
import type { ActivityLogRow, Json, StaffRow, StaffSessions } from "../types";

/* ───────────── كلمة المرور المؤقتة ───────────── */

const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "-_.!#";
const ALL = LOWER + UPPER + DIGITS;

/** 14 خانة: كل فئة مرة على الأقل، بلا أحرف متشابهة (0/O وl/1)، ومن مولّد التشفير. تستوفي newPasswordSchema (10 فأكثر، حرف ورقم) */
export function generateTempPassword(length = 14): string {
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < length) chars.push(pick(ALL));
  // خلط Fisher-Yates بمولّد التشفير
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/* ───────────── المشرفون ───────────── */

export interface StaffMember extends StaffRow {
  permissions: GrantablePermission[];
  /** مقفل بعد محاولات دخول فاشلة وما انتهى قفله */
  locked_now: boolean;
}

function isLocked(s: Pick<StaffRow, "locked_until">): boolean {
  return s.locked_until != null && Date.parse(s.locked_until) > Date.now();
}

export async function loadStaffMembers(db: Executor): Promise<StaffMember[]> {
  const [staff, grants] = await Promise.all([
    db.select("staff", { order: [{ column: "role" }, { column: "created_at" }] }),
    db.select("staff_permissions", { columns: ["staff_id", "permission_key"] }),
  ]);
  const byStaff = new Map<string, string[]>();
  for (const g of grants) byStaff.set(g.staff_id, [...(byStaff.get(g.staff_id) ?? []), g.permission_key]);
  // القائد أولاً ثم المشرفون ثم المندوبون
  const rank = { leader: 0, supervisor: 1, agent: 2 } as const;
  return staff
    .map((s) => ({ ...s, permissions: sanitizeGrants(byStaff.get(s.id) ?? []), locked_now: isLocked(s) }))
    .sort((a, b) => rank[a.role] - rank[b.role] || a.created_at.localeCompare(b.created_at));
}

export async function loadStaffMember(db: Executor, id: string): Promise<StaffMember | null> {
  const row = await db.selectOne("staff", { filters: [eq("id", id)] });
  if (!row) return null;
  const grants = await db.select("staff_permissions", { columns: ["permission_key"], filters: [eq("staff_id", id)] });
  return { ...row, permissions: sanitizeGrants(grants.map((g) => g.permission_key)), locked_now: isLocked(row) };
}

/** جلسات الموظف ومرات دخوله بالوقت والجهاز (دالة staff_sessions للقائد) */
export async function loadStaffSessions(db: Executor, staffId: string): Promise<StaffSessions> {
  return db.rpc("staff_sessions", { p_staff: staffId });
}

/* ───────────── سجل النشاط ───────────── */

export interface ActivityEntry {
  id: number;
  at: string;
  actor_id: string | null;
  actor_name: string;
  actor_type: ActivityLogRow["actor_type"];
  action: string;
  entity: string;
  entity_id: string | null;
  before: Json | null;
  after: Json | null;
  ip: string | null;
}

export interface ActivityPage {
  rows: ActivityEntry[];
  hasMore: boolean;
}

function activityFilters(f: ActivityFilters): Filter[] {
  const filters: Filter[] = [];
  if (f.actor) filters.push(eq("actor_id", f.actor));
  if (f.entity) filters.push(eq("entity", f.entity));
  if (f.action) filters.push({ column: "action", op: "like", value: `${f.action}%` });
  // اليوم بتوقيت الرياض (UTC+3) كاملاً: من منتصف ليل الرياض إلى منتصف ليل اليوم التالي
  if (f.from) filters.push(gte("at", `${f.from}T00:00:00+03:00`));
  if (f.to) filters.push(lt("at", `${addCalendarDays(f.to, 1)}T00:00:00+03:00`));
  return filters;
}

async function actorNames(db: Executor, rows: readonly ActivityLogRow[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((r) => r.actor_id).filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const [staff, customers] = await Promise.all([
    db.select("staff", { columns: ["id", "display_name"], filters: [inList("id", ids)] }),
    db.select("customers", { columns: ["id", "name"], filters: [inList("id", ids)] }),
  ]);
  for (const s of staff) names.set(s.id, s.display_name);
  for (const c of customers) if (!names.has(c.id)) names.set(c.id, c.name?.trim() || "عميل");
  return names;
}

/** صفحة من السجل الأحدث أولاً. limit/offset صريحان لخدمة التصدير بالحد الأعلى */
export async function loadActivity(db: Executor, f: ActivityFilters, opts: { limit?: number; offset?: number } = {}): Promise<ActivityPage> {
  const limit = opts.limit ?? ACTIVITY_PAGE_SIZE;
  const offset = opts.offset ?? (f.page - 1) * ACTIVITY_PAGE_SIZE;
  const rows = await db.select("activity_log", {
    filters: activityFilters(f),
    order: [{ column: "at", ascending: false }, { column: "id", ascending: false }],
    limit: limit + 1,
    offset,
  });
  const page = rows.slice(0, limit);
  const names = await actorNames(db, page);
  return {
    hasMore: rows.length > limit,
    rows: page.map((r) => ({
      id: r.id,
      at: r.at,
      actor_id: r.actor_id,
      actor_name: r.actor_id ? (names.get(r.actor_id) ?? "حساب محذوف") : r.actor_type === "system" ? "النظام" : "—",
      actor_type: r.actor_type,
      action: r.action,
      entity: r.entity,
      entity_id: r.entity_id,
      before: r.before,
      after: r.after,
      ip: r.ip,
    })),
  };
}

/** كيانات السجل التي كُتب فيها شيء (للفلتر): أحدث 3000 صف تكفي لأنواعه كلها */
export async function loadActivityEntities(db: Executor): Promise<string[]> {
  const rows = await db.select("activity_log", { columns: ["entity"], order: [{ column: "at", ascending: false }], limit: 3000 });
  return [...new Set(rows.map((r) => r.entity))].sort();
}

/* ───────────── الأداء ───────────── */

/** أداء كل موظف في الفترة. مهلة الرد تُحسب بقاعدة الدوام والإيقاف (replyDueAt) لا بساعة الحائط */
export async function loadPerformance(db: Executor, range: { from: string; to: string }, deadline: DeadlineSettings): Promise<StaffPerformance[]> {
  const rows = await db.rpc("admin_staff_performance", {
    p_from: `${range.from}T00:00:00+03:00`,
    p_to: `${addCalendarDays(range.to, 1)}T00:00:00+03:00`,
  });
  return summarizePerformance(rows, deadline);
}
