import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { ORDER_MESSAGES_CONSENT_TEXT, SENDING_LABEL } from "./texts";

/**
 * سطر موافقة رسائل الطلب فوق الإرسال (الملحق أ 5.2): الإرسال هو الموافقة، والنص نفسه يُحفظ مع الطلب.
 */
export function ConsentNote() {
  return (
    <p className="consent-note">
      <Icon name="messageCircle" size={16} />
      <span>{ORDER_MESSAGES_CONSENT_TEXT}</span>
    </p>
  );
}

/** خطأ الإرسال من الخادم داخل شريط الإجراء، فوق الزر الذي ضُغط — يُعلَن لقارئ الشاشة */
export function SubmitMessage({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="form-error actionbar-msg" role="alert">
      {error}
    </p>
  );
}

/** نص زر الإرسال: اسمه، أو «جارٍ الإرسال…» أثناء النداء */
export function SubmitLabel({ sending, children }: { sending: boolean; children: ReactNode }) {
  return <>{sending ? SENDING_LABEL : children}</>;
}
