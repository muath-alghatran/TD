"use client";

import { useCallback, useId, useState, type ReactNode } from "react";
import { AdminIcon } from "./AdminIcon";
import { Dialog } from "./Dialog";

export interface ConfirmOptions {
  /** فعل الإجراء نفسه: «تأكيد الدفع»، «إلغاء الطلب TD-00042» */
  title: string;
  /** ما سيحدث بالضبط، سطر لكل أثر: «يُسجَّل دفع 350 ر.س كاش»، «يبدأ تجهيز الطلب» */
  details: readonly ReactNode[];
  /** الزر يقول ما يحدث: «أكّد الدفع»، «ألغِ الطلب» (لا «موافق») */
  confirmLabel: string;
  cancelLabel?: string;
  /** danger: إجراء نهائي لا يُتراجع عنه (إلغاء، استرداد، تعطيل حساب) */
  tone?: "default" | "danger";
  /** الإجراء الخطر: نص يكتبه الموظف حرفياً قبل التأكيد (رمز الطلب عادة) */
  typeToConfirm?: string;
  /** أو خانة تأكيد صريح. الخطر بلا الاثنين يأخذ «فهمت أن هذا الإجراء نهائي» */
  acknowledge?: string;
  /** سطر السجل تحت التفاصيل (null يخفيه) */
  auditNote?: string | null;
}

export interface ConfirmDialogProps extends ConfirmOptions {
  open: boolean;
  onClose: () => void;
  /** ينفذ الإجراء. يرجع نص خطأ يظهر في النافذة (وتبقى مفتوحة)، أو لا شيء فتنغلق */
  onConfirm: () => void | string | null | Promise<void | string | null>;
}

const DEFAULT_ACK = "فهمت أن هذا الإجراء نهائي";
const DEFAULT_AUDIT = "يُسجَّل الإجراء باسمك ووقته في السجل.";

function normalizeTyped(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim()
    .toUpperCase();
}

/**
 * تأكيد كل إجراء مالي أو نهائي (برومت v3.0 §5): يذكر ما سيحدث بالضبط، والإجراء الخطر يحتاج كتابة نص
 * أو تأكيداً صريحاً، والزر يقول الفعل. أثناء التنفيذ لا تنغلق، والخطأ يظهر داخلها.
 *
 *   <ConfirmDialog open={open} onClose={() => setOpen(false)} title="تأكيد الدفع"
 *     details={["يُسجَّل دفع 350 ر.س كاش برقم المرجع", "يبدأ تجهيز الطلب"]}
 *     confirmLabel="أكّد الدفع" onConfirm={async () => (await confirmPayment(id)).error} />
 *
 * أو بخطاف useConfirm حين يكفي نعم/لا قبل نداء الخادم.
 */
export function ConfirmDialog({ open, onClose, ...rest }: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} describedBy={bodyId} dismissible={!busy}>
      <ConfirmBody {...rest} titleId={titleId} bodyId={bodyId} busy={busy} setBusy={setBusy} onClose={onClose} />
    </Dialog>
  );
}

function ConfirmBody({
  title,
  details,
  confirmLabel,
  cancelLabel = "رجوع",
  tone = "default",
  typeToConfirm,
  acknowledge,
  auditNote = DEFAULT_AUDIT,
  onConfirm,
  onClose,
  titleId,
  bodyId,
  busy,
  setBusy,
}: Omit<ConfirmDialogProps, "open"> & { titleId: string; bodyId: string; busy: boolean; setBusy: (v: boolean) => void }) {
  const inputId = useId();
  const [typed, setTyped] = useState("");
  const [acked, setAcked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const danger = tone === "danger";
  const ackText = acknowledge ?? (danger && !typeToConfirm ? DEFAULT_ACK : undefined);
  const typedOk = !typeToConfirm || normalizeTyped(typed) === normalizeTyped(typeToConfirm);
  const ready = typedOk && (!ackText || acked);

  async function run() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await onConfirm();
      if (typeof result === "string" && result) {
        setError(result);
        setBusy(false);
        return;
      }
      setBusy(false);
      onClose();
    } catch {
      setError("ما تم الإجراء. تأكد من الاتصال وحاول مرة ثانية.");
      setBusy(false);
    }
  }

  return (
    <form
      className={`adm-confirm${danger ? " is-danger" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        void run();
      }}
    >
      <div className="adm-confirm-hd">
        <span className="tile-ic" aria-hidden="true">
          <AdminIcon name={danger ? "alertTriangle" : "circleCheck"} size={22} strokeWidth={1.75} />
        </span>
        <h2 id={titleId} className="adm-confirm-title">
          {title}
        </h2>
      </div>

      <div id={bodyId} className="adm-confirm-body">
        <p className="adm-confirm-lead">عند التأكيد:</p>
        <ul className="adm-confirm-list">
          {details.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        {auditNote ? <p className="adm-confirm-audit">{auditNote}</p> : null}
      </div>

      {typeToConfirm ? (
        <div className="adm-field adm-confirm-type">
          <label className="label" htmlFor={inputId}>
            اكتب{" "}
            <b className="t-data" translate="no">
              {typeToConfirm}
            </b>{" "}
            للتأكيد
          </label>
          <input
            id={inputId}
            className="input"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            disabled={busy}
            data-autofocus
          />
        </div>
      ) : null}

      {ackText ? (
        <label className="adm-check adm-confirm-check">
          <input type="checkbox" checked={acked} onChange={(e) => setAcked(e.target.checked)} disabled={busy} data-autofocus={typeToConfirm ? undefined : true} />
          <span>{ackText}</span>
        </label>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="adm-confirm-actions">
        <button type="submit" className="btn btn-primary" disabled={!ready || busy} aria-busy={busy || undefined}>
          {busy ? "جارٍ التنفيذ…" : confirmLabel}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy} data-autofocus={danger ? undefined : true}>
          {cancelLabel}
        </button>
      </div>
    </form>
  );
}

const CLOSED: ConfirmOptions = { title: "", details: [], confirmLabel: "" };

/**
 * تأكيد بنعم/لا قبل نداء الخادم:
 *   const { confirm, dialog } = useConfirm();
 *   if (await confirm({ title: "إلغاء الطلب", details: [...], confirmLabel: "ألغِ الطلب", tone: "danger", typeToConfirm: code })) …
 *   return <>{…}{dialog}</>;
 * لإظهار التنفيذ والخطأ داخل النافذة استعمل ConfirmDialog مع onConfirm.
 */
export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; dialog: ReactNode } {
  const [request, setRequest] = useState<{ options: ConfirmOptions; resolve: (ok: boolean) => void } | null>(null);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ options, resolve })), []);
  const dialog = (
    <ConfirmDialog
      {...(request?.options ?? CLOSED)}
      open={request !== null}
      onConfirm={() => {
        request?.resolve(true);
      }}
      onClose={() => {
        request?.resolve(false);
        setRequest(null);
      }}
    />
  );
  return { confirm, dialog };
}
