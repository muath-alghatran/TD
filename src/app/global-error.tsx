"use client";

import { Sheet } from "@/components/ui/Sheet";
import "./globals.css";

/**
 * خطأ في الهيكل الجذري نفسه (layout.tsx): Next يستبدل الصفحة كلها بهذا المكوّن، فيرسم <html>
 * و<body> بنفسه. النص والشكل مثل error.tsx، بلا أشرطة الموقع لأن الخطأ قد يكون فيها.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ar" dir="rtl" className="h-full antialiased">
      <body className="min-h-full">
        <title>حدث خطأ ما — ترست درايف</title>
        <main id="main" className="stage">
          <div className="lede">
            <span className="t-eyebrow">خطأ غير متوقع</span>
            <h1>
              حدث خطأ ما
              <br />
              <em>لسنا متأكدين لماذا</em>
            </h1>
            <p>حاول مرة أخرى، أو ابدأ من جديد إن استمرت المشكلة.</p>
          </div>
          <Sheet>
            <button className="act" onClick={reset}>
              حاول مرة أخرى
            </button>
          </Sheet>
        </main>
      </body>
    </html>
  );
}
