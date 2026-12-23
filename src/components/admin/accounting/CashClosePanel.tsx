"use client";

import { useState } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { Field } from "@/components/admin/kit/Field";
import { formatClock } from "@/components/admin/kit/time";
import { submitCashClosingAction } from "@/lib/actions/admin/accounting";
import type { MyCashDay } from "@/lib/db/admin/accounting";
import { parseSarToHalalas } from "@/lib/validation/admin/accounting";
import { cashDiff, KIND_LABEL, sar, signedAmount } from "./model";
import { useRun } from "./use-run";

/**
 * إغلاق كاش المشرف اليومي (برومت v3.0 §5.8): النظام يعرض ما سجّله باسمك من كاش في اليوم (دفعات ناقص
 * مستردات)، وتكتب أنت المعدود في الدرج، فيظهر الفرق قبل الإرسال. الإرسال يُعاد قبل اعتماد القائد، وبعد
 * الاعتماد يُقفل. التأكيد يقول المبلغين والفرق بالضبط.
 */
export function CashClosePanel({ data, staffName }: { data: MyCashDay; staffName: string }) {
  const run = useRun();
  const closing = data.closing;
  const approved = closing?.status === "approved";
  const [counted, setCounted] = useState(closing ? String(closing.counted / 100) : "");
  const [note, setNote] = useState(closing?.note ?? "");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = parseSarToHalalas(counted);
  const valid = parsed !== null && !Number.isNaN(parsed);
  const diff = valid ? cashDiff(parsed, data.system) : null;

  async function submit(): Promise<string | null> {
    if (!valid) return "اكتب المبلغ المعدود بالريال";
    return run(() => submitCashClosingAction({ day: data.day, counted: parsed, note: note.trim() || null }), "أُرسل إغلاق كاش اليوم للقائد");
  }

  return (
    <div className="acc-cash">
      <section className="card acc-cash-main" aria-labelledby="cash-sum">
        <h2 id="cash-sum" className="acc-h">
          كاش {staffName} ليوم <span className="t-data">{data.day}</span>
        </h2>
        <dl className="acc-sum">
          <div>
            <dt>اللي يحسبه النظام</dt>
            <dd className="t-data">{sar(data.system)}</dd>
          </div>
          <div>
            <dt>اللي عددته في الدرج</dt>
            <dd className="t-data">{valid ? sar(parsed) : "—"}</dd>
          </div>
          <div className={`acc-diff${diff ? ` is-${diff.tone}` : ""}`}>
            <dt>الفرق</dt>
            <dd>{diff ? diff.text : "اكتب المعدود"}</dd>
          </div>
        </dl>

        {approved ? (
          <p className="acc-locked" role="status">
            <Chip tone="ok" icon="circleCheck">
              اعتمده القائد
            </Chip>{" "}
            الإغلاق اعتُمد برقم النظام <span className="t-data">{sar(closing.system)}</span> والمعدود <span className="t-data">{sar(closing.counted)}</span>، وما يتغير.
          </p>
        ) : (
          <form
            className="acc-cash-form"
            onSubmit={(e) => {
              e.preventDefault();
              setError(valid ? null : "اكتب المبلغ المعدود بالريال: أرقام فقط، وهللتان على الأكثر");
              if (valid) setOpen(true);
            }}
          >
            <Field label="المعدود في الدرج (ر.س)" hint="عدّ الكاش اللي بيدك الحين، بالريال" error={error} required>
              {(p) => <input {...p} className="input" inputMode="decimal" dir="ltr" lang="en" autoComplete="off" value={counted} onChange={(e) => setCounted(e.target.value)} placeholder="0" />}
            </Field>
            <Field label="ملاحظة" optional hint="لو فيه فرق اكتب سببه">
              {(p) => <textarea {...p} className="textarea" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}
            </Field>
            <div className="acc-cash-go">
              <button type="submit" className="btn btn-primary btn-lg">
                {closing ? "عدّل الإغلاق وأرسله" : "أرسل الإغلاق للقائد"}
              </button>
              {closing ? (
                <Chip tone="wait">أُرسل، بانتظار القائد</Chip>
              ) : null}
            </div>
          </form>
        )}
      </section>

      <section className="card" aria-labelledby="cash-moves">
        <h2 id="cash-moves" className="acc-h">
          حركات الكاش باسمك اليوم
        </h2>
        {data.payments.length === 0 ? (
          <EmptyState icon="banknote" title="ما سجّلت كاش اليوم" compact heading={3}>
            أي دفع كاش تؤكده من الطلب يظهر هنا، وتغلقه آخر اليوم.
          </EmptyState>
        ) : (
          <ul className="acc-moves">
            {data.payments.map((p) => (
              <li key={p.id}>
                <span className="t-data">{formatClock(p.at)}</span>
                <span className="t-data" translate="no">
                  {p.request_code}
                </span>
                <span>{KIND_LABEL[p.kind]}</span>
                <b className="t-data">
                  {p.kind === "refund" ? "−" : ""}
                  {sar(signedAmount({ kind: "payment", amount: p.amount }))}
                </b>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="cash-recent">
        <h2 id="cash-recent" className="acc-h">
          آخر إغلاقاتك
        </h2>
        {data.recent.length === 0 ? (
          <p className="acc-dim">ما أرسلت إغلاقاً بعد.</p>
        ) : (
          <ul className="acc-moves">
            {data.recent.map((c) => {
              const d = cashDiff(c.counted, c.system);
              return (
                <li key={c.id}>
                  <span className="t-data">{c.day}</span>
                  <span>
                    <span className="t-data">{sar(c.counted)}</span> مقابل <span className="t-data">{sar(c.system)}</span>
                  </span>
                  <span className={`acc-diff-txt is-${d.tone}`}>{d.text}</span>
                  <Chip tone={c.status === "approved" ? "ok" : "wait"}>{c.status === "approved" ? "معتمد" : "بانتظار القائد"}</Chip>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`إرسال إغلاق كاش ${data.day}`}
        details={[
          `المعدود ${sar(valid ? parsed : null)} مقابل ${sar(data.system)} يحسبها النظام: ${diff?.text ?? ""}`,
          "يصل الإغلاق للقائد ليعتمده، وتقدر تعدّله قبل اعتماده",
          "بعد اعتماد القائد يُقفل ولا يتغير",
        ]}
        confirmLabel="أرسل الإغلاق"
        onConfirm={submit}
      />
    </div>
  );
}
