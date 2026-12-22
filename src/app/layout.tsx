import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ChromeGate } from "@/components/shell/ChromeGate";
import { FocusReveal } from "@/components/shell/FocusReveal";
import { LocalDataCleanup } from "@/components/shell/LocalDataCleanup";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { ViewportGuard } from "@/components/shell/ViewportGuard";
import { WebMetrics } from "@/components/shell/WebMetrics";
import { CENTER } from "@/lib/center-info";
import { SITE_URL } from "@/lib/certificate-sample";
import { getSite } from "@/lib/data/site";
import { appSurface, onVercel } from "@/lib/db/driver";
import { MOTION_INIT_SCRIPT } from "@/lib/motion";
import { THEME_COLORS, THEME_INIT_SCRIPT } from "@/lib/theme";
import { VEHICLE_SHAPE_INIT_SCRIPT } from "@/lib/vehicle-shape";
import "./globals.css";

/* الخطوط (docs/brief-v1.2.md §3): Barlow Condensed لأرقام العناوين واللاتيني، وBarlow للنص
   والأرقام اللاتينية، وIBM Plex Sans Arabic خط النص العربي. عناوين العربي: Readex Pro في
   الفاتح «أ» وChanga في الليلي «ب»، بالوزنين 600 و700 فقط. الترتيب في مجموعات globals.css.

   الملفات داخل المشروع في src/app/fonts (برومت v3.0 §4.7، القرار 309): البناء لا يعتمد على
   Google Fonts، والملفات نفسها التي خدمها v2.1 (القرار 321). نفس المجموعات الفرعية التي كانت تُطلب من Google (latin لـBarlow، وarabic للعربي)
   بنفس unicode-range. اسم العائلة صريح في declarations (Barlow، IBM Plex Sans Arabic …) فتتوحد
   أوزان النداءين في عائلة واحدة كما كانت، ومجموعات globals.css تبدأ بالأسماء نفسها. متغيرات
   next/font هنا (--nf-*) تحمل اسماً مولّداً غير اسم العائلة فلا تستعملها globals.css: متغيرات
   --font-* معرّفة فيها بالأسماء الصريحة ووجوه Arial البديلة بمقاييس v2.1 (adjustFontFallback
   مطفأ هنا لأن حسابه من ملف المجموعة الفرعية يختلف). خيارات next/font تُقرأ وقت البناء فتُكتب
   قيماً حرفية لا ثوابت.

   التحميل المسبق (docs/brief-v2.1.md §8أ): ثمانية ملفات فقط، هي ما ترسمه الشاشة الأولى في كل
   الصفحات: نص عربي 400 و500 و600، وعنوان عربي (ملف واحد للوزنين)، ولاتيني النص 400 و600،
   وأرقام العناوين 600 و700. الأوزان الأقل ظهوراً (عربي 700، ولاتيني 500 و700) تُعرَّف في نداء
   ثانٍ بالاسم نفسه وبلا تحميل مسبق، فيطلبها المتصفح حين تُرسم فقط. وChanga للوضع الليلي بلا
   تحميل مسبق.

   ترتيب التحميل المسبق (القرار 374): Next يرتّب وسوم preload أبجدياً على اسم الملف الناتج، لا على
   ترتيب النداءات هنا، والمتصفح يجلبها بهذا الترتيب. فأسماء الملفات الثمانية تبدأ برقم أولويتها في
   التخطيط: نص العربي 400 ثم 600 (هما ما يغيّر التفاف السطور إن وصلا بعد أول رسم)، ثم لاتيني النص
   400 و600 (منه المسافات والأرقام داخل النص العربي)، ثم عربي 500، ثم العنوان، ثم أرقام العناوين.
   ملف جديد بتحميل مسبق يأخذ رقمه حسب أثره في الالتفاف، واختبار e2e/26 يثبت الترتيب. */

const barlow = localFont({
  src: [
    { path: "./fonts/3-barlow-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/4-barlow-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--nf-barlow",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Barlow" },
    { prop: "unicode-range", value: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD" },
  ],
});

const barlowRest = localFont({
  src: [
    { path: "./fonts/barlow-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/barlow-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--nf-barlow-rest",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [
    { prop: "font-family", value: "Barlow" },
    { prop: "unicode-range", value: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD" },
  ],
});

const barlowCondensed = localFont({
  src: [
    { path: "./fonts/7-barlow-condensed-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/8-barlow-condensed-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--nf-barlow-condensed",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Barlow Condensed" },
    { prop: "unicode-range", value: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD" },
  ],
});

const ibmPlexSansArabic = localFont({
  src: [
    { path: "./fonts/1-ibm-plex-sans-arabic-arabic-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/5-ibm-plex-sans-arabic-arabic-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/2-ibm-plex-sans-arabic-arabic-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--nf-ibm-plex-sans-arabic",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "IBM Plex Sans Arabic" },
    { prop: "unicode-range", value: "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC,U+102E0-102FB,U+10E60-10E7E,U+10EC2-10EC4,U+10EFC-10EFF,U+1EE00-1EE03,U+1EE05-1EE1F,U+1EE21-1EE22,U+1EE24,U+1EE27,U+1EE29-1EE32,U+1EE34-1EE37,U+1EE39,U+1EE3B,U+1EE42,U+1EE47,U+1EE49,U+1EE4B,U+1EE4D-1EE4F,U+1EE51-1EE52,U+1EE54,U+1EE57,U+1EE59,U+1EE5B,U+1EE5D,U+1EE5F,U+1EE61-1EE62,U+1EE64,U+1EE67-1EE6A,U+1EE6C-1EE72,U+1EE74-1EE77,U+1EE79-1EE7C,U+1EE7E,U+1EE80-1EE89,U+1EE8B-1EE9B,U+1EEA1-1EEA3,U+1EEA5-1EEA9,U+1EEAB-1EEBB,U+1EEF0-1EEF1" },
  ],
});

const ibmPlexSansArabicBold = localFont({
  src: [{ path: "./fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2", weight: "700", style: "normal" }],
  variable: "--nf-ibm-plex-sans-arabic-bold",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [
    { prop: "font-family", value: "IBM Plex Sans Arabic" },
    { prop: "unicode-range", value: "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC,U+102E0-102FB,U+10E60-10E7E,U+10EC2-10EC4,U+10EFC-10EFF,U+1EE00-1EE03,U+1EE05-1EE1F,U+1EE21-1EE22,U+1EE24,U+1EE27,U+1EE29-1EE32,U+1EE34-1EE37,U+1EE39,U+1EE3B,U+1EE42,U+1EE47,U+1EE49,U+1EE4B,U+1EE4D-1EE4F,U+1EE51-1EE52,U+1EE54,U+1EE57,U+1EE59,U+1EE5B,U+1EE5D,U+1EE5F,U+1EE61-1EE62,U+1EE64,U+1EE67-1EE6A,U+1EE6C-1EE72,U+1EE74-1EE77,U+1EE79-1EE7C,U+1EE7E,U+1EE80-1EE89,U+1EE8B-1EE9B,U+1EEA1-1EEA3,U+1EEA5-1EEA9,U+1EEAB-1EEBB,U+1EEF0-1EEF1" },
  ],
});

const readexPro = localFont({
  src: [{ path: "./fonts/6-readex-pro-arabic-wght-normal.woff2", weight: "600 700", style: "normal" }],
  variable: "--nf-readex-pro",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Readex Pro" },
    { prop: "unicode-range", value: "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC,U+102E0-102FB,U+10E60-10E7E,U+10EC2-10EC4,U+10EFC-10EFF,U+1EE00-1EE03,U+1EE05-1EE1F,U+1EE21-1EE22,U+1EE24,U+1EE27,U+1EE29-1EE32,U+1EE34-1EE37,U+1EE39,U+1EE3B,U+1EE42,U+1EE47,U+1EE49,U+1EE4B,U+1EE4D-1EE4F,U+1EE51-1EE52,U+1EE54,U+1EE57,U+1EE59,U+1EE5B,U+1EE5D,U+1EE5F,U+1EE61-1EE62,U+1EE64,U+1EE67-1EE6A,U+1EE6C-1EE72,U+1EE74-1EE77,U+1EE79-1EE7C,U+1EE7E,U+1EE80-1EE89,U+1EE8B-1EE9B,U+1EEA1-1EEA3,U+1EEA5-1EEA9,U+1EEAB-1EEBB,U+1EEF0-1EEF1" },
  ],
});

const changa = localFont({
  src: [{ path: "./fonts/changa-arabic-wght-normal.woff2", weight: "600 700", style: "normal" }],
  variable: "--nf-changa",
  display: "swap",
  adjustFontFallback: false,
  // يُحمَّل حين يُستعمل فقط (الوضع الليلي)، فلا يزاحم خطوط الفاتح في أول تحميل
  preload: false,
  declarations: [
    { prop: "font-family", value: "Changa" },
    { prop: "unicode-range", value: "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC,U+102E0-102FB,U+10E60-10E7E,U+10EC2-10EC4,U+10EFC-10EFF,U+1EE00-1EE03,U+1EE05-1EE1F,U+1EE21-1EE22,U+1EE24,U+1EE27,U+1EE29-1EE32,U+1EE34-1EE37,U+1EE39,U+1EE3B,U+1EE42,U+1EE47,U+1EE49,U+1EE4B,U+1EE4D-1EE4F,U+1EE51-1EE52,U+1EE54,U+1EE57,U+1EE59,U+1EE5B,U+1EE5D,U+1EE5F,U+1EE61-1EE62,U+1EE64,U+1EE67-1EE6A,U+1EE6C-1EE72,U+1EE74-1EE77,U+1EE79-1EE7C,U+1EE7E,U+1EE80-1EE89,U+1EE8B-1EE9B,U+1EEA1-1EEA3,U+1EEA5-1EEA9,U+1EEAB-1EEBB,U+1EEF0-1EEF1" },
  ],
});

/** «ميزان وكهرباء سيارات في حائل — ترست درايف» — عنوان الرئيسية، وقالب بقية الصفحات */
const HOME_TITLE = `${CENTER.tagline} — ${CENTER.nameAr}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: HOME_TITLE,
    template: `%s — ${CENTER.nameAr}`,
  },
  description: CENTER.summary,
  applicationName: CENTER.nameAr,
  openGraph: {
    type: "website",
    locale: "ar_SA",
    siteName: CENTER.nameAr,
    title: HOME_TITLE,
    description: CENTER.summary,
  },
  twitter: {
    card: "summary_large_image",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const site = await getSite();
  // سطح اللوحة وحده (APP_SURFACE=admin): روابطها بلا بادئة (/orders) فلا يعرفها ChromeGate من العنوان،
  // فرأس الموقع وفوتره لا يُرسمان أصلاً. في السطحين معاً (محلياً) يكفي ChromeGate بالبادئة /admin.
  const siteChrome = appSurface() !== "admin";
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${barlow.variable} ${barlowRest.variable} ${barlowCondensed.variable} ${ibmPlexSansArabic.variable} ${ibmPlexSansArabicBold.variable} ${readexPro.variable} ${changa.variable} h-full antialiased`}
    >
      <head>
        {/* يطبّق الوضع المحفوظ قبل أول رسم لتفادي وميض الوضع الخاطئ */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* سمات الحركة قبل أول رسم — حالة البداية تُرسم مباشرة بلا وميض (src/lib/motion.ts) */}
        <script dangerouslySetInnerHTML={{ __html: MOTION_INIT_SCRIPT }} />
        {/* شكل حقل السيارة قبل أول رسم: شريحة أو منتقٍ مفتوح، فلا يقفز النموذج بعد الترطيب (src/lib/vehicle-shape.ts) */}
        <script dangerouslySetInnerHTML={{ __html: VEHICLE_SHAPE_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {/* أول ما يصله مستخدم لوحة المفاتيح: يتخطى الرأس إلى محتوى الصفحة */}
        <a href="#main" className="skip-link">
          انتقل إلى المحتوى
        </a>
        <LocalDataCleanup />
        <FocusReveal />
        <ViewportGuard />
        {/* سكربتا القياس يخدمهما مسار /_vercel على Vercel وحده؛ محلياً يعطيان 404 وأخطاء في الطرفية */}
        {siteChrome && onVercel() && <WebMetrics />}
        {siteChrome && (
          <ChromeGate>
            <SiteHeader />
          </ChromeGate>
        )}
        {children}
        {siteChrome && (
          <ChromeGate>
            <SiteFooter site={site} />
          </ChromeGate>
        )}
      </body>
    </html>
  );
}
