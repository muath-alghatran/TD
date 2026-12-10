import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { FullConfig } from "@playwright/test";

/**
 * تسخين صور الخادم المحلي قبل أول اختبار.
 *
 * خادم `next start` (Next 16.3) يجهّز كل مقاس صورة عند أول طلب له. إذا انقطع ذلك الطلب في منتصف
 * التجهيز (المتصفح غيّر الصفحة، وهذا ما تفعله الاختبارات حين تغيّر عرض الشاشة ثم تنتقل) يبقى المقاس معلقاً
 * في الخادم حتى يُعاد تشغيله، وأي صفحة تطلبه بعدها لا يكتمل تحميلها. السبب في Next نفسه: جلب الصورة
 * الداخلي ينتظر نهاية ردّ مربوط بمقبس الطلب الأول، والمقبس المقطوع لا يُنهيه.
 *
 * العلاج هنا: نطلب كل مقاسات الصور المذكورة في الصفحات المبنية مرة واحدة وبالتتابع، فتُخزَّن على القرص،
 * وما خُزّن يُرسل من القرص ولا يتأثر بانقطاع أي طلب. الإنتاج على Vercel لا يمر بهذا المسار (الصور هناك
 * تجهّزها خدمة Vercel)، فالتسخين للخادم المحلي فقط.
 */
const PAGES_DIR = join(process.cwd(), ".next", "server", "app");
const IMAGE_URL = /\/_next\/image\?url=[^"\s,]+/g;
const TIMEOUT_MS = 20_000;

function htmlFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...htmlFiles(path));
    else if (entry.name.endsWith(".html")) out.push(path);
  }
  return out;
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) return;
  const { hostname } = new URL(baseURL);
  if (hostname !== "localhost" && hostname !== "127.0.0.1") return;
  if (!existsSync(PAGES_DIR)) return;

  const urls = new Set<string>();
  for (const file of htmlFiles(PAGES_DIR)) {
    for (const match of readFileSync(file, "utf8").matchAll(IMAGE_URL)) urls.add(match[0].replaceAll("&amp;", "&"));
  }

  for (const url of urls) {
    let status: number;
    try {
      // نفس ترويسة المتصفح: مفتاح التخزين يتبع الصيغة المختارة منها
      const res = await fetch(new URL(url, baseURL), {
        headers: { accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await res.arrayBuffer();
      status = res.status;
    } catch {
      throw new Error(`الخادم لم يرسل الصورة خلال ${TIMEOUT_MS / 1000} ثانية: ${url}\nأعد تشغيل next start ثم شغّل الاختبارات.`);
    }
    if (status !== 200) throw new Error(`الصورة رجعت بالحالة ${status}: ${url}`);
  }
}
