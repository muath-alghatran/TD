"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { Chip } from "@/components/admin/kit/Chip";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { formatDayTime } from "@/components/admin/kit/time";
import { useToast } from "@/components/admin/kit/Toast";
import {
  composeMessageAction,
  markSentAction,
  openWhatsAppAction,
} from "@/lib/actions/admin/orders";
import { OFFICIAL_ACCOUNT_HINT } from "@/lib/admin/orders/message";
import {
  ORDER_MESSAGE_NAMES,
  type OrderMessageKey,
} from "@/lib/admin/orders/templates";

export interface MessageChoice {
  key: OrderMessageKey | "approval";
  label: string;
}

export interface MessageLog {
  id: string;
  template_key: string;
  opened_at: string | null;
  opened_by_name: string | null;
  sent_at: string | null;
}

/**
 * رسالة واتساب للعميل (برومت v3.0 §5.3 والملحق ب 9.3): معاينة قابلة للتعديل من القالب، ونسخ، وفتح wa.me
 * برقم العميل (يُسجَّل «فُتحت» بمن ضغط ولا يبدأ مهلة الدفع)، وزر «أرسلتها» (يبدأ مهلة رابط الدفع). تلميح:
 * الرسائل من حساب الأعمال الرسمي. الرقم الكامل لا يدخل الصفحة: رابط wa.me يرجع من الخادم عند الضغط.
 */
export function MessagePanel({
  requestId,
  choices,
  log,
  canStartPaymentWindow,
  paymentLinkSentAt,
}: {
  requestId: string;
  choices: MessageChoice[];
  log: MessageLog[];
  /** الاعتماد بدفع إلكتروني ولم تبدأ مهلة الرابط بعد */
  canStartPaymentWindow: boolean;
  paymentLinkSentAt: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [choice, setChoice] = useState<MessageChoice["key"]>(
    choices[0]?.key ?? "approval",
  );
  const [text, setText] = useState("");
  const [resolvedKey, setResolvedKey] =
    useState<OrderMessageKey>("approved_online");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notificationId, setNotificationId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"open" | "sent" | null>(null);

  useEffect(() => {
    let live = true;
    void composeMessageAction({ request_id: requestId, key: choice }).then(
      (result) => {
        if (!live) return;
        setLoading(false);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setError(null);
        setText(result.text);
        setResolvedKey(result.key);
      },
    );
    return () => {
      live = false;
    };
  }, [choice, requestId]);

  function pick(key: MessageChoice["key"]) {
    setLoading(true);
    setChoice(key);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.show({ message: "نُسخت الرسالة", tone: "success" });
    } catch {
      setError("تعذّر النسخ: حدّد النص وانسخه يدوياً.");
    }
  }

  async function open() {
    setBusy("open");
    setError(null);
    const result = await openWhatsAppAction({
      request_id: requestId,
      template_key: resolvedKey,
      body: text,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotificationId(result.notification_id);
    window.open(result.url, "_blank", "noopener,noreferrer");
    toast.show({
      message:
        "فُتح واتساب وسُجّل «فُتحت». المهلة ما بدأت: اضغط «أرسلتها» بعد الإرسال.",
      tone: "success",
    });
    router.refresh();
  }

  async function sent() {
    setBusy("sent");
    setError(null);
    const result = await markSentAction({
      request_id: requestId,
      notification_id: notificationId,
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.show({ message: "سُجّل الإرسال وبدأت مهلة الدفع", tone: "success" });
    router.refresh();
  }

  if (choices.length === 0) return null;
  return (
    <DetailSection title="رسالة العميل على واتساب" id="message">
      <div className="adm-ord-msg">
        {choices.length > 1 ? (
          <div
            className="adm-ord-msg-pick"
            role="group"
            aria-label="نوع الرسالة"
          >
            {choices.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`btn ${choice === c.key ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={choice === c.key}
                onClick={() => pick(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : (
          <p className="adm-ord-msg-name">{ORDER_MESSAGE_NAMES[resolvedKey]}</p>
        )}
        <label className="label" htmlFor="order-msg">
          نص الرسالة (تقدر تعدّله قبل النسخ أو الفتح)
        </label>
        <textarea
          id="order-msg"
          className="textarea adm-ord-msg-text"
          rows={10}
          value={loading ? "جارٍ تجهيز الرسالة…" : text}
          disabled={loading}
          onChange={(e) => setText(e.target.value)}
          dir="rtl"
        />
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="adm-ord-msg-btns">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void copy()}
            disabled={loading || text === ""}
          >
            <AdminIcon name="copy" size={18} /> انسخ الرسالة
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void open()}
            disabled={loading || text === "" || busy !== null}
            aria-busy={busy === "open" || undefined}
          >
            <AdminIcon name="messageCircle" size={18} /> افتح واتساب للعميل
          </button>
          {canStartPaymentWindow ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void sent()}
              disabled={busy !== null}
              aria-busy={busy === "sent" || undefined}
            >
              <AdminIcon name="send" size={18} /> أرسلتها، ابدأ مهلة الدفع
            </button>
          ) : null}
        </div>
        <p className="hint">{OFFICIAL_ACCOUNT_HINT}</p>
        {paymentLinkSentAt ? (
          <p className="hint">
            بدأت مهلة الدفع {formatDayTime(paymentLinkSentAt)}.
          </p>
        ) : null}
        {log.length > 0 ? (
          <ul className="adm-ord-msg-log" aria-label="سجل الرسائل">
            {log.map((n) => (
              <li key={n.id}>
                <Chip tone={n.sent_at ? "accent" : "outline"}>
                  {n.sent_at ? "أُرسلت" : "فُتحت"}
                </Chip>
                <span>
                  {ORDER_MESSAGE_NAMES[n.template_key as OrderMessageKey] ??
                    n.template_key}
                </span>
                {n.opened_at ? (
                  <span className="muted">
                    {" "}
                    — {n.opened_by_name ?? "موظف"} {formatDayTime(n.opened_at)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </DetailSection>
  );
}
