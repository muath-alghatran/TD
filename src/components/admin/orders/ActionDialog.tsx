"use client";

import { useId, useState, type ReactNode } from "react";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { Dialog } from "@/components/admin/kit/Dialog";

export interface ActionDialogProps {
  open: boolean;
  onClose: () => void;
  /** فعل الإجراء نفسه: «اعتمد الطلب TD-00042» */
  title: string;
  /** ما سيحدث بالضبط، سطر لكل أثر */
  details: readonly ReactNode[];
  /** الزر يقول ما يحدث: «اعتمد وجهّز الرسالة» */
  confirmLabel: string;
  tone?: "default" | "danger";
  /** حقول النموذج بين الأثر والأزرار */
  children?: ReactNode;
  /** يمنع التأكيد (حقل ناقص) */
  disabled?: boolean;
  /** يرجع نص الخطأ فيبقى في النافذة، أو null فتُغلق */
  onConfirm: () => Promise<string | null>;
  /** أي حاجة تأكيد صريح لإجراء نهائي */
  acknowledge?: string;
  wide?: boolean;
}

/**
 * نافذة إجراء بحقول (اعتماد، دفع، استرداد، تسليم…): نفس بنية ConfirmDialog (الأثر بالضبط، وسطر السجل،
 * وزر يقول الفعل) لكن بحقول تدخل في الإجراء. المحتوى يُرسم والنافذة مفتوحة فقط فتبدأ حالته من جديد.
 */
export function ActionDialog(props: ActionDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      labelledBy={titleId}
      describedBy={bodyId}
      dismissible={!busy}
      className={props.wide ? "adm-ord-wide" : undefined}
    >
      <Body
        {...props}
        titleId={titleId}
        bodyId={bodyId}
        busy={busy}
        setBusy={setBusy}
      />
    </Dialog>
  );
}

function Body({
  onClose,
  title,
  details,
  confirmLabel,
  tone = "default",
  children,
  disabled,
  onConfirm,
  acknowledge,
  titleId,
  bodyId,
  busy,
  setBusy,
}: ActionDialogProps & {
  titleId: string;
  bodyId: string;
  busy: boolean;
  setBusy: (v: boolean) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [acked, setAcked] = useState(false);
  const danger = tone === "danger";
  const ready = !disabled && (!acknowledge || acked);

  async function run() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await onConfirm();
      if (result) {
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
      className={`adm-confirm adm-ord-form${danger ? " is-danger" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        void run();
      }}
    >
      <div className="adm-confirm-hd">
        <span className="tile-ic" aria-hidden="true">
          <AdminIcon
            name={danger ? "alertTriangle" : "circleCheck"}
            size={22}
            strokeWidth={1.75}
          />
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
        <p className="adm-confirm-audit">
          يُسجَّل الإجراء باسمك ووقته في السجل.
        </p>
      </div>
      {children ? <div className="adm-ord-fields">{children}</div> : null}
      {acknowledge ? (
        <label className="adm-check adm-confirm-check">
          <input
            type="checkbox"
            checked={acked}
            onChange={(e) => setAcked(e.target.checked)}
            disabled={busy}
          />
          <span>{acknowledge}</span>
        </label>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="adm-confirm-actions">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!ready || busy}
          aria-busy={busy || undefined}
        >
          {busy ? "جارٍ التنفيذ…" : confirmLabel}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onClose}
          disabled={busy}
        >
          رجوع
        </button>
      </div>
    </form>
  );
}
