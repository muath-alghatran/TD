"use client";

import { useState } from "react";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { useToast } from "@/components/admin/kit/Toast";
import type { CsvResult } from "@/lib/actions/admin/accounting";
import { downloadText } from "./use-run";

/** زر تصدير CSV: ينادي الخادم (يتحقق من الصلاحية) ثم ينزّل الملف. الزر يقول ما يحدث ويعلن العدد */
export function CsvButton({ label, run, disabled }: { label: string; run: () => Promise<CsvResult>; disabled?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function click() {
    setBusy(true);
    try {
      const r = await run();
      if (!r.ok) {
        toast.show({ message: r.error, tone: "error" });
        return;
      }
      downloadText(r.filename, r.csv);
      toast.show({ message: `نزل ملف ${r.filename} (${r.rows.toLocaleString("en-US")} صف)`, tone: "success" });
    } catch {
      toast.show({ message: "ما تم التصدير. تأكد من الاتصال وحاول مرة ثانية.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="btn btn-secondary" onClick={() => void click()} disabled={disabled || busy} aria-busy={busy || undefined}>
      <AdminIcon name="download" size={18} />
      {busy ? "يجهّز الملف…" : label}
    </button>
  );
}
