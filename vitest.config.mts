import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // نفس اختصار tsconfig — لاختبار المكونات التي تستورد «@/…»
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // ملفات الخادم تستورد «server-only» (يحلّه Next وحده)، والاختبار يعاملها كخادم
      "server-only": fileURLToPath(new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // دوال القراءة تقيم القاعدة المحلية (PGlite) مرة لكل ملف اختبار، نحو 3 ثوانٍ وأكثر تحت الحمل
    testTimeout: 20_000,
    // نسخ العمل المؤقتة (.claude/worktrees) فيها نسخة من كل اختبار، فلا تُحسب مرتين
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
