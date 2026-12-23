"use server";
/**
 * تصدير التقارير CSV (برومت v3.0 §5.10) — بصلاحية reports. الترتيب (خطة v3.0 §8): تحقق zod، ثم الجلسة
 * (requireStaff('reports')، والتكلفة للقائد وحده فلا تدخل ملف غيره)، ثم القراءة بجلسة المستخدم (RLS).
 * الملف UTF-8 بعلامة BOM ليفتحه Excel بالعربية، وتُمنع الصيغ في الخلايا. الفعل لا يكتب شيئاً.
 */
import { unstable_rethrow } from "next/navigation";
import {
  FULFILLMENT_NAMES,
  KIND_NAMES,
  METHOD_NAMES,
  percentOf,
  resolveRange,
  sarCell,
  toCsv,
} from "@/components/admin/reports/model";
import {
  loadDemandReport,
  loadOrdersReport,
  loadPaymentsInRange,
  loadReviewsReport,
  loadShippingReport,
  loadUnpriced,
  loadVatMeter,
} from "@/lib/db/admin/reports";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { requireStaff } from "@/lib/db/session";
import { STAFF_STAGE_LABELS } from "@/lib/domain/transitions";
import { minutesToClock, riyadhParts } from "@/lib/domain/working-hours";
import { exportReportSchema, REPORT_MESSAGES } from "@/lib/validation/admin/reports";

export type ExportReportResult = { ok: true; filename: string; csv: string; rows: number } | { ok: false; error: string; code: string };

function when(at: string | null): string {
  if (!at) return "";
  const p = riyadhParts(at);
  return `${p.date} ${minutesToClock(p.minute)}`;
}

export async function exportReportAction(input: unknown): Promise<ExportReportResult> {
  const parsed = exportReportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: REPORT_MESSAGES.invalid, code: "invalid_entry" };
  const { report } = parsed.data;
  try {
    const { db, staff } = await requireStaff("reports", { onFail: "throw" });
    const now = new Date();
    const range = resolveRange({ range: parsed.data.range, from: parsed.data.from, to: parsed.data.to }, now);
    const stamp = `${range.from}_${range.to}`;
    let headers: string[] = [];
    let rows: (string | number | null)[][] = [];

    if (report === "orders" || report === "commitment") {
      const data = await loadOrdersReport(db, range, now);
      if (report === "orders") {
        headers = ["رمز الطلب", "النوع", "المرحلة", "حالة الدفع", "وقت الإرسال", "وقت الاعتماد", "وقت الدفع", "وقت التسليم", "طريقة الاستلام", "الإجمالي (ر.س)"];
        rows = data.requests.map((r) => [r.code, KIND_NAMES[r.kind] ?? r.kind, STAFF_STAGE_LABELS[r.stage as keyof typeof STAFF_STAGE_LABELS] ?? r.stage, r.payment_status, when(r.submitted_at), when(r.approved_at), when(r.paid_at), when(r.delivered_at), r.fulfillment ? FULFILLMENT_NAMES[r.fulfillment] : "", sarCell(r.total)]);
      } else {
        headers = ["البند", "العدد"];
        const c = data.commitment;
        rows = [["رُدّ عليه في الوقت", c.met], ["رُدّ عليه متأخراً", c.late], ["مفتوح وتجاوز الوعد", c.openOverdue], ["مفتوح داخل الوعد", c.open], ["نسبة الالتزام", percentOf(c.rate)], ...c.worst.map((w) => [`تأخر ${w.code}${w.open ? " (مفتوح)" : ""}`, `${w.hours} ساعة`])];
      }
    } else if (report === "sales") {
      const payments = await loadPaymentsInRange(db, range.fromAt, range.toAt);
      headers = ["الوقت", "نوع الحركة", "طريقة الدفع", "المبلغ (ر.س)"];
      rows = payments.rows.map((p) => [when(p.at), p.kind === "refund" ? "استرداد" : "دفعة", METHOD_NAMES[p.method] ?? p.method, sarCell(p.kind === "refund" ? -p.amount : p.amount)]);
    } else if (report === "unpriced") {
      const { groups } = await loadUnpriced(db);
      headers = ["النظام", "القطعة", "الجودات بلا سعر"];
      rows = groups.flatMap((g) => g.parts.map((p) => [g.systemName, p.name, p.grades.join(" / ")]));
    } else if (report === "demand") {
      const { groups } = await loadDemandReport(db, range);
      headers = ["الطلب", "رقم القطعة", "عدد المرات", "المدن", "السبب", "آخر مرة"];
      rows = groups.map((g) => [g.title, g.oem, g.count, g.cities.join(" / "), g.reasons.join(" / "), when(g.latest)]);
    } else if (report === "reviews") {
      const data = await loadReviewsReport(db, range);
      const s = data.summary;
      headers = ["البند", "القيمة"];
      rows = [["عدد التقييمات", s.count], ["متوسط القطعة", s.part], ["متوسط التغليف", s.packing], ["متوسط التوصيل", s.delivery], ["طابقت السيارة: نعم", s.matchedYes], ["طابقت السيارة: لا", s.matchedNo], ["نسبة المطابقة", percentOf(s.matchRate)], ...data.unmatched.map((u) => [`لم تطابق: ${u.code}`, `${u.item} — ${u.vehicle}`])];
    } else if (report === "shipping") {
      const data = await loadShippingReport(db, range, { leader: staff.role === "leader" });
      const s = data.summary;
      headers = ["الناقل", "المدينة", "عدد الشحنات", "متوسط الأيام", "أقل", "أكثر"];
      rows = s.delivery.map((d) => [d.carrier, d.city, d.count, d.avgDays, d.minDays, d.maxDays]);
      rows.push(["", "", "", "", "", ""]);
      rows.push(["رسوم الشحن المحصّلة (ر.س)", sarCell(s.fees.collected), "", "", "", ""]);
      if (s.fees.cost !== null) rows.push(["تكلفة الشحن الفعلية (ر.س)", sarCell(s.fees.cost), "", "", "", ""]);
      rows.push(["نسبة الالتزام بالوعد", percentOf(s.promise.rate), "", "", "", ""]);
    } else {
      const { meter } = await loadVatMeter(db, now);
      headers = ["الشهر", "الصافي (ر.س)"];
      rows = [...meter.months.map((m) => [m.month, sarCell(m.net)]), ["المجموع", sarCell(meter.total)], ["الحد (375,000)", sarCell(meter.threshold)], ["النسبة من الحد", percentOf(meter.ratio)]];
    }
    return { ok: true, filename: `td-${report}-${stamp}.csv`, csv: toCsv(headers, rows), rows: rows.length };
  } catch (error) {
    unstable_rethrow(error);
    const e = toDbError(error);
    if (e.code !== "42501" && e.code !== "PT401") console.error("[admin:reports] export", report, e.code, String(e.dbMessage));
    return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
  }
}
