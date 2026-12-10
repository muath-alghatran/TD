import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // نفس اختصار tsconfig — لاختبار المكونات التي تستورد «@/…»
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // نسخ العمل المؤقتة (.claude/worktrees) فيها نسخة من كل اختبار، فلا تُحسب مرتين
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
