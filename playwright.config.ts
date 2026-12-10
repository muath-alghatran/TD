import { defineConfig } from "@playwright/test";

/**
 * اختبارات مسار العميل (الخطوة 8). على رابط المعاينة: E2E_BASE_URL=https://… npm run test:e2e
 * وبدونه تشتغل على نسخة الإنتاج المحلية (next start) من نفس الـ commit.
 */
const external = process.env.E2E_BASE_URL;
const baseURL = external ?? "http://localhost:3100";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  // يسخّن صور الخادم المحلي قبل أول اختبار (السبب في e2e/global-setup.ts)، ولا يفعل شيئاً على رابط معاينة
  globalSetup: "./e2e/global-setup.ts",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL,
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
    trace: "off",
  },
  webServer: external
    ? undefined
    : { command: "npx next start -p 3100", url: "http://localhost:3100", reuseExistingServer: true, timeout: 120_000 },
});
