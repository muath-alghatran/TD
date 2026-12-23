/**
 * ثوابت الدخول المشتركة بين الخادم والمتصفح وproxy (بلا server-only ولا قاعدة): طول الكود، ومهلة
 * إعادة الإرسال، وعلامة «داخل» على الجهاز، والبريد الاصطناعي للموظفين، ومسارات دخول اللوحة.
 */

/** طول كود الدخول بالجوال (Supabase Phone OTP، وفي المحلي كود الاختبار) */
export const OTP_LENGTH = 6;

/** مهلة «إعادة الإرسال» بالثواني */
export const RESEND_SECONDS = 45;

/** طول كود تطبيق التحقق (TOTP) */
export const TOTP_LENGTH = 6;

/** اسم المُصدر في تطبيق التحقق (يظهر فوق الحساب في التطبيق) */
export const TOTP_ISSUER = "TrustDrive";

/**
 * علامة «العميل داخل» على الجهاز، بلا أي بيانات: يقرؤها المتصفح ليعرف هل يسأل الخادم عن الجلسة،
 * فلا يُرسل زائر طلباً للخادم مع كل صفحة. الجلسة نفسها في كوكي الدخول، وهذه علامة فقط يضعها الخادم
 * عند الدخول ويحذفها عند الخروج أو انتهاء الجلسة.
 */
export const AUTH_HINT_COOKIE = "td-auth";

/** حدث localStorage يُبلغ التبويبات الأخرى بالدخول أو الخروج */
export const AUTH_EVENT_KEY = "td-auth-event";

/**
 * البريد الاصطناعي للموظف (القرار 315): اسم المستخدم ← <username>@staff.trustdrive.invalid. النطاق
 * محجوز (RFC 2606) لا يستقبل بريداً، فلا رابط استعادة يذهب لأحد؛ القائد يعيد تعيين كلمة المرور.
 */
export const STAFF_EMAIL_DOMAIN = "staff.trustdrive.invalid";

/** نفس قيد staff.username في القاعدة */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function staffEmail(username: string): string {
  return `${normalizeUsername(username)}@${STAFF_EMAIL_DOMAIN}`;
}

/** «moath@staff.trustdrive.invalid» ← «moath»، وغير بريد الموظفين ← null */
export function usernameFromEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const suffix = `@${STAFF_EMAIL_DOMAIN}`;
  const lower = email.trim().toLowerCase();
  if (!lower.endsWith(suffix)) return null;
  const name = lower.slice(0, -suffix.length);
  return USERNAME_PATTERN.test(name) ? name : null;
}

/** مسارات دخول الموظفين — تعمل في السطحين (ما يبدأ بـ /admin لا يُعاد كتابته) */
export const ADMIN_HOME = "/admin";
export const STAFF_LOGIN_PATH = "/admin/login";
export const STAFF_PASSWORD_PATH = "/admin/password";
export const STAFF_MFA_PATH = "/admin/mfa";

/** صفحة دخول العميل */
export const CUSTOMER_LOGIN_PATH = "/login";

/** ترويسة يضعها proxy بالمسار الأصلي (مع الاستعلام) لصفحات الجلسة، فتعرف requireStaff أين ترجع بعد الدخول */
export const PATH_HEADER = "x-td-path";
