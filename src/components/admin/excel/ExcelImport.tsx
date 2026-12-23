"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { applyPricesImportAction, exportPricesAction, previewPricesImportAction, type ExcelPreview } from "@/lib/actions/admin/excel";
import { readXlsx, XlsxError, type XlsxCell } from "@/lib/xlsx";
import { ITEM_TYPE_LABEL, PRICE_SHEET_NAME } from "@/lib/xlsx/prices";
import { AdminIcon } from "../kit/AdminIcon";
import { Chip } from "../kit/Chip";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { EmptyState } from "../kit/EmptyState";
import { LoadingState, SkeletonRows } from "../kit/Skeleton";
import { StatCard, StatGrid } from "../kit/StatCard";
import { useToast } from "../kit/Toast";
import { useAdminHref } from "../shell/AdminHref";
import { base64ToBytes, diffValueText, FIELD_LABEL } from "./format";

/** أقصى صفوف تُعرض في جدول الفروقات (الدفعة كلها تُعتمد مهما عُرض) */
const SHOW_DIFF = 300;
const SHOW_ERRORS = 100;

type Phase =
  | { kind: "idle" }
  | { kind: "reading"; fileName: string }
  | { kind: "ready"; fileName: string; rows: XlsxCell[][]; preview: ExcelPreview }
  | { kind: "done"; batchId: string; rows: number; changes: number };

/** الورقة المقصودة: «الأسعار» إن وُجدت وإلا الأولى */
function pickRows(file: ArrayBuffer): XlsxCell[][] {
  const book = readXlsx(new Uint8Array(file));
  return (book.sheets.find((s) => s.name === PRICE_SHEET_NAME) ?? book.sheets[0]).rows;
}

export function ExcelImport() {
  const toast = useToast();
  const href = useAdminHref();
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function download() {
    setExporting(true);
    setError(null);
    const result = await exportPricesAction();
    setExporting(false);
    if (!result.ok) return setError(result.error);
    const blob = new Blob([base64ToBytes(result.base64) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = result.filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.show({ message: `نزل الملف: ${result.rows.toLocaleString("en-US")} صف`, tone: "success" });
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!/\.xlsx$/i.test(file.name)) {
      setError("الملف لازم يكون Excel بصيغة ‎.xlsx‎.");
      return;
    }
    setPhase({ kind: "reading", fileName: file.name });
    try {
      const rows = pickRows(await file.arrayBuffer());
      const result = await previewPricesImportAction({ rows });
      if (!result.ok) {
        setPhase({ kind: "idle" });
        setError(result.error);
        return;
      }
      setPhase({ kind: "ready", fileName: file.name, rows, preview: result.preview });
    } catch (e) {
      setPhase({ kind: "idle" });
      setError(e instanceof XlsxError ? e.message : "تعذّرت قراءة الملف. جرّب تصدّر ملفاً جديداً وتعدّل عليه.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  async function apply(): Promise<string | null> {
    if (phase.kind !== "ready") return null;
    const result = await applyPricesImportAction({ rows: phase.rows, fingerprint: phase.preview.fingerprint });
    if (!result.ok) return result.error;
    setPhase({ kind: "done", batchId: result.batch_id, rows: result.rows, changes: result.changes });
    toast.show({ message: `انعتمدت الدفعة: ${result.rows.toLocaleString("en-US")} صف`, tone: "success" });
    return null;
  }

  const ready = phase.kind === "ready" ? phase : null;
  const counts = ready?.preview.counts;
  const blocked = !!ready && (ready.preview.fileErrors.length > 0 || ready.preview.errors.length > 0);
  const nothing = !!ready && !blocked && ready.preview.diff.length === 0;

  return (
    <div className="adm-xl">
      <section className="card adm-xl-step" aria-labelledby="xl-export">
        <h2 id="xl-export" className="adm-sec-title">
          1. نزّل الأسعار الحالية
        </h2>
        <p className="adm-xl-note">
          ملف واحد فيه كل قطعة وجودة وشغل اليد والمفاتيح والتصفية والسطحة، مع تخصيصات الأجيال. ما له سعر بعد يطلع صفه فاضياً تعبّيه. عدّل
          السعر والضمان والتوفر فقط، وخلّ نوع البند والمرجع والجودة والجيل كما هي.
        </p>
        <div className="adm-xl-actions">
          <button type="button" className="btn btn-primary" onClick={download} disabled={exporting}>
            <AdminIcon name="download" size={18} />
            {exporting ? "جارٍ تجهيز الملف…" : "نزّل ملف الأسعار (xlsx)"}
          </button>
        </div>
      </section>

      <section className="card adm-xl-step" aria-labelledby="xl-import">
        <h2 id="xl-import" className="adm-sec-title">
          2. ارفع الملف بعد التعديل
        </h2>
        <p className="adm-xl-note">
          نقرأ الملف ونتحقق منه ونعرض لك الفروقات قبل أي حفظ. ما ينحفظ شيء إلا بعد ما تعتمد، وينحفظ كله دفعة واحدة أو ما ينحفظ.
        </p>
        <div className="adm-xl-actions">
          <label className="btn btn-secondary adm-xl-file">
            <AdminIcon name="fileText" size={18} />
            اختر ملف Excel
            <input
              ref={input}
              type="file"
              name="prices-file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="adm-xl-input"
              onChange={(e) => void choose(e.target.files?.[0])}
              aria-label="ملف الأسعار بعد التعديل"
            />
          </label>
          {phase.kind === "ready" || phase.kind === "done" ? (
            <button type="button" className="btn btn-ghost" onClick={() => setPhase({ kind: "idle" })}>
              ابدأ من جديد
            </button>
          ) : null}
        </div>
        {error ? (
          <p className="adm-xl-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {phase.kind === "reading" ? (
        <LoadingState label={`جارٍ قراءة ${phase.fileName} والتحقق منها…`}>
          <SkeletonRows rows={4} cols={4} />
        </LoadingState>
      ) : null}

      {ready && counts ? (
        <section className="adm-xl-preview" aria-labelledby="xl-preview">
          <h2 id="xl-preview" className="adm-sec-title">
            3. راجع الفروقات
            <span className="adm-xl-file-name" dir="auto">
              {ready.fileName}
            </span>
          </h2>
          <StatGrid label="ملخص الملف">
            <StatCard label="صفوف قُرئت" value={counts.rows} />
            <StatCard label="تتغير" value={counts.changed} tone={counts.changed > 0 && !blocked ? "live" : "default"} />
            <StatCard label="أسعار جديدة" value={counts.created} />
            <StatCard label="بلا تغيير" value={counts.unchanged} />
            <StatCard label="فيها أخطاء" value={counts.errors} />
          </StatGrid>

          {ready.preview.fileErrors.length > 0 ? (
            <div className="card adm-xl-issues" role="alert">
              {ready.preview.fileErrors.map((m) => (
                <p key={m}>{m}</p>
              ))}
            </div>
          ) : null}

          {ready.preview.errors.length > 0 ? (
            <div className="card adm-xl-issues">
              <h3 className="adm-sec-title">أخطاء لازم تتصحح قبل الاعتماد</h3>
              <ul className="adm-xl-errors" aria-label="أخطاء الملف">
                {ready.preview.errors.slice(0, SHOW_ERRORS).map((e, i) => (
                  <li key={`${e.row}-${i}`}>
                    <Chip tone="outline">الصف {e.row}</Chip>
                    {e.column ? <span className="adm-xl-col">{e.column}</span> : null}
                    <span>{e.message}</span>
                  </li>
                ))}
              </ul>
              {counts.errors > SHOW_ERRORS ? <p className="adm-xl-note">وفيه أخطاء أخرى بعد هذي. صحّح وارفع الملف من جديد.</p> : null}
              <p className="adm-xl-note">صحّح الملف في Excel وارفعه من جديد. ما نعتمد ملفاً فيه أخطاء.</p>
            </div>
          ) : null}

          {nothing ? (
            <EmptyState icon="circleCheck" title="الملف مطابق للأسعار الحالية" heading={3}>
              ما فيه شيء يتغير. عدّل سعراً أو ضماناً أو توفراً في الملف وارفعه من جديد.
            </EmptyState>
          ) : null}

          {ready.preview.diff.length > 0 ? (
            <div className="card adm-xl-diff">
              <div className="adm-xl-table-wrap">
                <table className="adm-xl-table">
                  <caption className="visually-hidden">الفروقات: القديم ثم الجديد لكل صف</caption>
                  <thead>
                    <tr>
                      <th scope="col">الصف</th>
                      <th scope="col">البند</th>
                      <th scope="col">التغيير (القديم ← الجديد)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ready.preview.diff.slice(0, SHOW_DIFF).map((d) => (
                      <tr key={d.row}>
                        <td className="num">{d.row}</td>
                        <th scope="row">
                          <span className="adm-xl-item">{d.name}</span>
                          <span className="adm-xl-sub">
                            {ITEM_TYPE_LABEL[d.item_type]}
                            {d.grade_name ? ` · ${d.grade_name}` : ""}
                            {d.generation_id ? ` · ${d.generation_id}` : ""}
                            {d.created ? " · سعر جديد" : ""}
                          </span>
                        </th>
                        <td>
                          <ul className="adm-xl-changes">
                            {d.changes.map((c) => (
                              <li key={c.field}>
                                <span className="adm-xl-field">{FIELD_LABEL[c.field]}</span>
                                <span className="adm-xl-old">{diffValueText(c.field, c.old)}</span>
                                <span aria-hidden="true">←</span>
                                <span className="visually-hidden">إلى</span>
                                <strong className="adm-xl-new">{diffValueText(c.field, c.new)}</strong>
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {ready.preview.diff.length > SHOW_DIFF ? (
                <p className="adm-xl-note">
                  عرضنا أول {SHOW_DIFF} صف من {ready.preview.diff.length.toLocaleString("en-US")}. الاعتماد يشمل كلها.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="adm-xl-actions adm-xl-approve">
            <button type="button" className="btn btn-primary" disabled={blocked || nothing} onClick={() => setConfirming(true)}>
              اعتمد {counts.changed.toLocaleString("en-US")} تغييراً
            </button>
            {blocked ? <span className="adm-xl-note">الاعتماد مقفل لين تتصحح الأخطاء.</span> : null}
          </div>

          <ConfirmDialog
            open={confirming}
            onClose={() => setConfirming(false)}
            title="اعتماد الأسعار من الملف"
            details={[
              `${counts.changed.toLocaleString("en-US")} صف تتغير أسعارها أو ضمانها أو توفرها (منها ${counts.created.toLocaleString("en-US")} بلا سعر سابق).`,
              counts.cleared > 0 ? `${counts.cleared.toLocaleString("en-US")} صف تُمسح قيمته لأن خانته فاضية في الملف.` : "ما فيه قيمة تُمسح.",
              "تنكتب كلها دفعة واحدة: إذا فشل صف واحد ما ينكتب شيء.",
              "كل تغيير يدخل سجل القطعة بمعرّف الدفعة ومصدر «Excel»، وتظهر الأسعار الجديدة للعملاء خلال ثوانٍ.",
              "الطلبات المعتمدة ما تتغير أسعارها. وما فيه تراجع تلقائي: ملفك قبل التعديل هو نسختك الاحتياطية.",
            ]}
            confirmLabel={`اعتمد ${counts.changed.toLocaleString("en-US")} تغييراً`}
            onConfirm={apply}
          />
        </section>
      ) : null}

      {phase.kind === "done" ? (
        <EmptyState
          icon="circleCheck"
          title="انعتمدت الدفعة"
          heading={2}
          actions={
            <Link className="btn btn-secondary" href={href("/prices")}>
              افتح أسعار القطع
            </Link>
          }
        >
          {phase.rows.toLocaleString("en-US")} صف و{phase.changes.toLocaleString("en-US")} تغيير في السجل، ومعرّف الدفعة <bdi dir="ltr">{phase.batchId.slice(0, 8)}</bdi>. تظهر في سجل كل قطعة بمصدر Excel.
        </EmptyState>
      ) : null}
    </div>
  );
}
