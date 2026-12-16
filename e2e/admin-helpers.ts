import { expect, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

/**
 * دخول موظفي الاختبار المحليين في اختبارات اللوحة (src/lib/db/local/fixtures.ts — لا يُستورد هنا لأنه
 * server-only). كلمات المرور والسر قيم اختبار محلية للقاعدة في الذاكرة فقط، لا حسابات حقيقية:
 * - leader: القائد، بتطبيق تحقق مسجَّل مسبقاً (السر أدناه) فيُسأل عن الكود بعد كلمة المرور.
 * - supervisor: كل الصلاحيات القابلة للمنح، بلا تطبيق تحقق.
 * - supervisor2: بلا الاسترداد وبلا تعديل المحتوى والكتالوج ورؤية الجوال كاملاً.
 * - newsup: أول دخول، يُطلب منه تغيير كلمة المرور.
 * على رابط معاينة بقاعدة Supabase: E2E_STAFF_<USERNAME>_PASSWORD وE2E_LEADER_TOTP_SECRET.
 */
export type LocalStaffUser = "leader" | "supervisor" | "supervisor2" | "newsup";

/** نفس LOCAL_LEADER_TOTP_SECRET في src/lib/db/local/fixtures.ts */
const LOCAL_LEADER_TOTP = "ORSC23DPMNQWYLLMMVQWIZLSFV2G65DQ";

export function staffPassword(user: LocalStaffUser): string {
  return process.env[`E2E_STAFF_${user.toUpperCase()}_PASSWORD`] ?? `local-test-${user}`;
}

/** كود تطبيق التحقق الحالي للقائد */
export function leaderTotp(at: number = Date.now()): string {
  const secret = process.env.E2E_LEADER_TOTP_SECRET ?? LOCAL_LEADER_TOTP;
  return new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30, algorithm: "SHA1" }).generate({ timestamp: at });
}

/**
 * يدخل من /admin/login ويكمل ما بعده: تطبيق التحقق للقائد، وتغيير كلمة المرور لأول دخول (newPassword).
 * ينتهي في next (الافتراضي /admin) وفيه h1 الصفحة.
 */
export async function loginStaff(page: Page, user: LocalStaffUser, opts: { next?: string; newPassword?: string } = {}): Promise<void> {
  const next = opts.next ?? "/admin";
  await page.goto(`/admin/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("اسم المستخدم").fill(user);
  await page.getByLabel("كلمة المرور").fill(staffPassword(user));
  await page.getByRole("button", { name: /دخول اللوحة/ }).click();

  await page.waitForURL((url) => url.pathname !== "/admin/login");
  if (new URL(page.url()).pathname === "/admin/mfa") {
    await page.getByRole("textbox", { name: "الرقم الأول" }).click();
    await page.keyboard.type(leaderTotp());
    await page.waitForURL((url) => url.pathname !== "/admin/mfa");
  }
  if (new URL(page.url()).pathname === "/admin/password") {
    if (!opts.newPassword) throw new Error(`«${user}» يحتاج تغيير كلمة المرور: مرّر newPassword`);
    await page.getByLabel("كلمة المرور الجديدة").fill(opts.newPassword);
    await page.getByLabel("أكّد كلمة المرور").fill(opts.newPassword);
    await page.getByRole("button", { name: /احفظ كلمة المرور وكمّل/ }).click();
  }
  await page.waitForURL((url) => url.pathname === next);
  await expect(page.locator("main#main h1")).toBeVisible();
}
