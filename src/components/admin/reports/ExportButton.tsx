"use client";

import { useState } from "react";
import { exportReportAction } from "@/lib/actions/admin/reports";
import type { ReportKey } from "@/lib/validation/admin/reports";
import { AdminIcon } from "../kit/AdminIcon";
import { useToast } from "../kit/Toast";

/** ينزّل التقرير CSV (UTF-8 بعلامة BOM) من Server Action: الملف يُبنى في الخادم بصلاحية المستخدم */
export function ExportButton({ report, range, from, to, label = "نزّل CSV" }: { report: ReportKey; range: string | null; from: string; to: string; label?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const result = await exportReportAction({ report, range: range && range !== "custom" ? range : null, from: range === "custom" || !range ? from : null, to: range === "custom" || !range ? to : null });
      if (!result.ok) return toast.show({ message: result.error, tone: "error" });
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename;
      document.body.append(a);
      a.click();
      a.remove();
      // الإبطال الفوري يقطع التنزيل في كروم قبل أن يبدأ
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.show({ message: `نزل الملف ${result.filename}`, tone: "success" });
    } catch {
      toast.show({ message: "تعذّر التصدير، جرّب مرة ثانية", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className="btn btn-secondary btn-sm" onClick={run} disabled={busy} aria-busy={busy || undefined}>
      <AdminIcon name="download" size={16} strokeWidth={2} />
      {busy ? "جارٍ التجهيز…" : label}
    </button>
  );
}
