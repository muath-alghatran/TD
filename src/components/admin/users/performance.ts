/**
 * أداء المشرفين (برومت v3.0 §5.9): الطلبات التي عالجها كل موظف (من request_events بفاعلها)، ومتوسط وقت
 * الاعتماد مقابل وعد الرد، والإلغاءات، وطلبات الخصم. «الوعد» هو موعد الرد من replyDueAt (الإرسال + 12 ساعة
 * بقاعدة الدوام، مع إيقاف بانتظار بيانات منك)، لا ساعة الحائط. دوال صافية بلا قاعدة، آمنة للمتصفح.
 */
import type { AdminStaffPerformanceRow } from "@/lib/db/types";
import { replyDueAt, type DeadlineSettings } from "@/lib/domain/deadlines";
import { toMs } from "@/lib/domain/working-hours";

export interface StaffPerformance {
  staff_id: string;
  display_name: string;
  username: string;
  role: AdminStaffPerformanceRow["role"];
  active: boolean;
  /** طلبات لمس فيها الموظف حدثاً واحداً على الأقل */
  handled: number;
  approvals: number;
  /** متوسط الزمن من إرسال الطلب إلى اعتماده بالدقائق (بعد خصم مدد الإيقاف)، أو null بلا اعتمادات */
  avg_approval_minutes: number | null;
  /** اعتمادات تمت قبل موعد الرد */
  on_time: number;
  late: number;
  /** نسبة الالتزام بالوعد 0 إلى 100، أو null بلا اعتمادات */
  on_time_percent: number | null;
  cancelled: number;
  discount_requested: number;
  discount_decided: number;
}

export function summarizePerformance(rows: readonly AdminStaffPerformanceRow[], deadline: DeadlineSettings): StaffPerformance[] {
  return rows.map((row) => {
    let totalMinutes = 0;
    let onTime = 0;
    for (const a of row.approvals) {
      const approvedMs = toMs(a.approved_at);
      const submittedMs = toMs(a.submitted_at);
      const paused = Math.max(0, Number(a.paused_ms ?? 0));
      totalMinutes += Math.max(0, approvedMs - submittedMs - paused) / 60_000;
      const due = replyDueAt({ submitted_at: a.submitted_at, paused_ms: paused }, deadline);
      if (approvedMs <= due.getTime()) onTime += 1;
    }
    const n = row.approvals.length;
    return {
      staff_id: row.staff_id,
      display_name: row.display_name,
      username: row.username,
      role: row.role,
      active: row.active,
      handled: row.handled,
      approvals: n,
      avg_approval_minutes: n === 0 ? null : Math.round(totalMinutes / n),
      on_time: onTime,
      late: n - onTime,
      on_time_percent: n === 0 ? null : Math.round((onTime / n) * 100),
      cancelled: row.cancelled,
      discount_requested: row.discount_requested,
      discount_decided: row.discount_decided,
    };
  });
}

/** «45 دقيقة» و«3 ساعات و10 دقائق» و«يومان و4 ساعات» للمتوسط */
export function minutesText(minutes: number | null): string {
  if (minutes == null) return "—";
  const m = Math.round(minutes);
  if (m < 1) return "أقل من دقيقة";
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  const parts: string[] = [];
  if (days) parts.push(days === 1 ? "يوم" : days === 2 ? "يومان" : `${days} أيام`);
  if (hours) parts.push(hours === 1 ? "ساعة" : hours === 2 ? "ساعتان" : `${hours} ${hours <= 10 ? "ساعات" : "ساعة"}`);
  if (mins && days === 0) parts.push(mins === 1 ? "دقيقة" : mins === 2 ? "دقيقتان" : `${mins} ${mins <= 10 ? "دقائق" : "دقيقة"}`);
  return parts.join(" و");
}
