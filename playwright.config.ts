import { defineConfig } from "@playwright/test";

/**
 * اختبارات مسار العميل (الخطوة 8). على رابط المعاينة: E2E_BASE_URL=https://… npm run test:e2e
 * وبدونه تشتغل على نسخة الإنتاج المحلية (next start) من نفس الـ commit.
 */
const external = process.env.E2E_BASE_URL;
const baseURL = external ?? "http://localhost:3100";

/**
 * سطح اللوحة المستقل (APP_SURFACE=admin، e2e/42-admin-surface): خادم ثانٍ على النسخة المبنية نفسها، لأن السطح
 * يُقرأ وقت التشغيل. محلياً وفي CI يقوم وحده على 3101، وعلى رابط معاينة يُعطى رابط مشروع اللوحة في
 * E2E_ADMIN_SURFACE_URL (وبدونه يُتخطى الملف). ملف الإعداد يُحمَّل في كل عامل، فالمتغير يصل للاختبار.
 */
const adminSurfaceURL = process.env.E2E_ADMIN_SURFACE_URL ?? (external ? undefined : "http://localhost:3101");
if (adminSurfaceURL) process.env.E2E_ADMIN_SURFACE_URL = adminSurfaceURL;

/** ملفات لوحة التحكم: «<رقم>-admin-<اسم>.e2e.ts» */
const ADMIN_FILES = /[\\/]\d+-admin-[^\\/]*\.e2e\.ts$/;

/**
 * الخادمان يقومان من البناء الحالي في كل تشغيل. خادم قديم بقي على المنفذ يخدم بناءً سابقاً فلا تكتمل الصفحات،
 * لذلك لا يُعاد استعماله إلا بطلب صريح: E2E_REUSE_SERVER=1 (لمن شغّل `next start` بنفسه من البناء نفسه)،
 * وبدونه يتوقف التشغيل برسالة أن المنفذ مشغول. وقبل قيام الخادم الأول تُمسح صفحات ISR المحفوظة على القرص من
 * تشغيل سابق (السبب في scripts/e2e/clean-route-cache.mjs). الخادمان يقومان بالتتابع، فالمسح يسبقهما.
 */
const reuseExistingServer = process.env.E2E_REUSE_SERVER === "1";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  // يسخّن صور الخادم المحلي قبل أول اختبار (السبب في e2e/global-setup.ts)، ولا يفعل شيئاً على رابط معاينة
  globalSetup: "./e2e/global-setup.ts",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 2,
  // ملفات اللوحة تغيّر حالة مشتركة في القاعدة (الأسعار والسياسات والإعدادات والدوام)، فلا يعمل منها ملفان في
  // وقت واحد (ملف الأسعار كان يغيّر سعراً بين تصدير Excel وإعادة رفعه في ملف آخر)، ولا تعمل مع ملفات الموقع:
  // مشروع الموقع أولاً على العاملَين، ثم مشروع اللوحة ملفاً ملفاً. لتشغيل ملف لوحة وحده: ‎--project=admin --no-deps
  projects: [
    { name: "site", testIgnore: ADMIN_FILES },
    { name: "admin", testMatch: ADMIN_FILES, workers: 1, dependencies: ["site"] },
  ],
  reporter: [["list"]],
  use: {
    baseURL,
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
    trace: "off",
  },
  webServer: external
    ? undefined
    : [
        {
          command: "node scripts/e2e/clean-route-cache.mjs && npx next start -p 3100",
          url: "http://localhost:3100",
          // الخادم بتوقيت UTC مثل Vercel والمتصفح بتوقيت الرياض: نص يُنسَّق بتوقيت العملية يختلف بينهما فيسقط اختباره (القرار 384)
          env: { TZ: "UTC" },
          reuseExistingServer,
          timeout: 120_000,
        },
        {
          command: "npx next start -p 3101",
          // robots.txt يجيب عنه proxy نفسه على سطح اللوحة، فجاهزيته تعني أن السطح قائم
          url: "http://localhost:3101/robots.txt",
          env: { APP_SURFACE: "admin", TZ: "UTC" },
          reuseExistingServer,
          timeout: 120_000,
        },
      ],
});
