/**
 * أنواع الدخول المشتركة بين الخادم والمتصفح (بلا server-only): ما ترجعه Server Actions للواجهة.
 */

/** العميل الداخل كما تعرفه الواجهة — بلا أي حقل داخلي */
export interface ClientCustomer {
  id: string;
  name: string;
  /** 05xxxxxxxx */
  phone: string;
}

/** قناة كود الدخول: واتساب أو رسالة نصية في Supabase، و«test» لأرقام الاختبار المحلية */
export type OtpChannel = "whatsapp" | "sms" | "test";

/** تلميح أرقام الاختبار — يظهر في المشغّل المحلي وحده */
export interface LoginHint {
  firstPhone: string;
  lastPhone: string;
  code: string;
}

export type SendCodeResult =
  | { ok: true; phone: string; channel: OtpChannel; resendAfter: number }
  | { ok: false; error: string; field?: "name" | "phone" };

export type VerifyCodeResult =
  | { ok: true; customer: ClientCustomer; garageUploaded: number }
  | { ok: false; error: string; wrong?: boolean; field?: "name" | "phone" | "code" };

/** حالة نماذج الموظفين (useActionState): خطأ يظهر في النموذج، أو لا شيء (النجاح يعيد التوجيه) */
export interface StaffFormState {
  error: string | null;
  field?: string | null;
}

/** بدء تسجيل تطبيق التحقق: رمز QR وسر يُكتب يدوياً */
export type MfaEnrollResult =
  | { ok: true; factorId: string; qr: string; secret: string; uri: string }
  | { ok: false; error: string };
