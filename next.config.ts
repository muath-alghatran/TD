import type { NextConfig } from "next";

/**
 * ترويسات الأمان لكل المسارات (docs/brief-v2.1.md §8-ب):
 * - لا تخمين لنوع الملف، والمرجع يُرسل كاملاً داخل الموقع وبالنطاق فقط خارجه.
 * - الموقع لا يُضمَّن في إطار: X-Frame-Options للمتصفحات الأقدم، وframe-ancestors للحديثة.
 * - الكاميرا والميكروفون مغلقان، والموقع الجغرافي للموقع نفسه لأن طلب السطحة يستخدمه. رفع صورة
 *   الاستمارة حقل ملف عادي لا يحتاج إذن الكاميرا.
 * لا CSP مقيّدة للسكربتات الآن: سكربتا الوضع والحركة مضمّنان في <head>، وهي بند لاحق.
 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

/**
 * القاعدة المحلية (حسابات اختبار معروفة وبيانات في ذاكرة النسخة) لا تُنشر في إنتاج Vercel: البناء يفشل هنا
 * فتبقى النسخة السابقة منشورة. القاعدة نفسها (dbDriver وlocalDbForbidden في src/lib/db/driver.ts) منسوخة هنا
 * لأن ملف الإعداد يُحمَّل قبل مسارات المشروع.
 *
 * والمفتاح السري شرط ثانٍ: دخول الموظفين وحدود النماذج العامة وكود الدخول تعمل به من الخادم وحده (القرار
 * 360)، وبدونه يُرفض كل دخول وكل نموذج. نشرٌ بلا المفتاح موقعٌ معطّل، فيفشل البناء بدل أن يُنشر.
 */
export function assertProductionDatabase(env: NodeJS.ProcessEnv = process.env): void {
  if (env.VERCEL_ENV?.trim() !== "production") return;
  const forced = env.DB_DRIVER?.trim();
  const linked = Boolean(env.NEXT_PUBLIC_SUPABASE_URL?.trim() && env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim());
  const local = forced === "local" || forced === "memory" || (forced !== "supabase" && !linked);
  if (local) {
    throw new Error(
      "القاعدة المحلية لا تعمل في إنتاج Vercel: اربط Supabase (NEXT_PUBLIC_SUPABASE_URL وNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY وSUPABASE_SECRET_KEY في بيئة Production) قبل النشر.",
    );
  }
  // DB_DRIVER=supabase صراحةً بلا الرابط أو المفتاح العام: لا يرجع للقاعدة المحلية، لكنه يُنشر موقعاً لا يصل لقاعدته
  if (!linked) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL أو NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ناقص في بيئة Production على Vercel: الموقع لا يصل لقاعدته بدونهما. أضفهما في Settings ثم Environment Variables وأعد النشر.",
    );
  }
  if (!env.SUPABASE_SECRET_KEY?.trim()) {
    throw new Error(
      "SUPABASE_SECRET_KEY ناقص في بيئة Production على Vercel: دخول الموظفين وكود دخول العميل وحدود النماذج تعمل به من الخادم وحده، وبدونه يُرفض كل دخول وكل طلب. أضفه في Settings ثم Environment Variables وأعد النشر.",
    );
  }
}
assertProductionDatabase();

const nextConfig: NextConfig = {
  // مجلد البناء: الافتراضي ‎.next‎، ويتغير بـNEXT_DIST_DIR ليبني اختباران في وقت واحد كلٌّ في مجلده
  // (القرار 328). لا يُضبط على Vercel.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // القاعدة المحلية (PGlite: wasm وملف بيانات) تُحمَّل من node_modules كما هي في الخادم، لا تُحزم
  serverExternalPackages: ["@electric-sql/pglite"],
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
