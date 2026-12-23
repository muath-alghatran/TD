/**
 * رسائل الدخول بالعربي (لهجة سعودية خفيفة كما في الموقع). رسائل أخطاء القاعدة العامة في
 * src/lib/db/errors.ts، وهذه خاصة بخطوات الدخول نفسها. الأرقام لاتينية.
 */

/** «دقيقة» بعددها: 1 دقيقة، 2 دقيقتين، 3-10 دقائق، 11 فأكثر دقيقة */
export function minutesText(n: number): string {
  const m = Math.max(1, Math.ceil(n));
  if (m === 1) return "دقيقة";
  if (m === 2) return "دقيقتين";
  if (m <= 10) return `${m} دقائق`;
  return `${m} دقيقة`;
}

/** الدقائق الباقية حتى رفع القفل، لأقرب دقيقة (دقيقة على الأقل) */
export function minutesUntil(until: string | Date, now: Date = new Date()): number {
  const ms = (until instanceof Date ? until.getTime() : Date.parse(until)) - now.getTime();
  return Math.max(1, Math.round(ms / 60_000));
}

export const CUSTOMER_MESSAGES = {
  name: "اكتب اسمك عشان نخاطبك فيه.",
  phone: "رقم الجوال يبدأ بـ 05 ومن عشرة أرقام، مثل 0551234567.",
  code: "الكود غير صحيح. اكتبه مرة ثانية.",
  codeIncomplete: "اكتب الكود كاملاً.",
  sendLimited: "طلبت الكود مرات كثيرة. جرّب بعد ساعة.",
  verifyLimited: "محاولات كثيرة للكود. انتظر 10 دقائق وجرّب مرة ثانية.",
  testNumbersOnly: "في التطوير المحلي ادخل بأحد أرقام الاختبار: من 0500000001 إلى 0500000009.",
  sendFailed: "ما قدرنا نرسل الكود الحين. جرّب بعد شوي.",
  failed: "صار خطأ في الدخول. جرّب مرة ثانية.",
} as const;

export const STAFF_MESSAGES = {
  invalid: "اسم المستخدم أو كلمة المرور غير صحيحة.",
  username: "اكتب اسم المستخدم بالحروف الإنجليزية الصغيرة والأرقام، مثل moath.",
  password: "اكتب كلمة المرور.",
  inactive: "الحساب معطّل. تواصل مع القائد.",
  limited: "محاولات كثيرة من هذا الجهاز. جرّب بعد ربع ساعة.",
  failed: "صار خطأ في الدخول. جرّب مرة ثانية.",
  newPassword: "كلمة المرور الجديدة 10 أحرف على الأقل، وفيها حروف وأرقام.",
  mismatch: "كلمتا المرور غير متطابقتين.",
  sameAsUsername: "اختر كلمة مرور غير اسم المستخدم.",
  passwordFailed: "ما قدرنا نحفظ كلمة المرور. جرّب مرة ثانية.",
  totp: "الكود غير صحيح. اكتب الكود الحالي من تطبيق التحقق.",
  totpIncomplete: "اكتب الكود كاملاً من تطبيق التحقق.",
  mfaFailed: "ما قدرنا نفعّل تطبيق التحقق. جرّب مرة ثانية.",
  revoked: "انتهت جلستك. ادخل مرة ثانية.",
} as const;

/** «الحساب مقفول مؤقتاً… جرّب بعد 12 دقيقة» */
export function lockedMessage(until: string | Date | null, now: Date = new Date()): string {
  const tail = until ? `جرّب بعد ${minutesText(minutesUntil(until, now))}.` : "جرّب بعد ربع ساعة.";
  return `الحساب مقفول مؤقتاً بعد محاولات كثيرة. ${tail}`;
}

/** سبب الرجوع لصفحة دخول الموظفين (?reason=) */
export function staffLoginReason(reason: string | null | undefined): string | null {
  if (reason === "revoked") return STAFF_MESSAGES.revoked;
  if (reason === "inactive") return STAFF_MESSAGES.inactive;
  return null;
}
