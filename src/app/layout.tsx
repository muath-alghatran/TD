import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, Changa, IBM_Plex_Sans_Arabic, Readex_Pro } from "next/font/google";
import { ChromeGate } from "@/components/shell/ChromeGate";
import { FocusReveal } from "@/components/shell/FocusReveal";
import { LocalDataCleanup } from "@/components/shell/LocalDataCleanup";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { ViewportGuard } from "@/components/shell/ViewportGuard";
import { CENTER } from "@/lib/center-info";
import { SITE_URL } from "@/lib/certificate-sample";
import { getSite } from "@/lib/data/site";
import { MOTION_INIT_SCRIPT } from "@/lib/motion";
import { THEME_COLORS, THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

/* الخطوط (docs/brief-v1.2.md §3): Barlow Condensed لأرقام العناوين واللاتيني، وBarlow للنص
   والأرقام اللاتينية، وIBM Plex Sans Arabic خط النص العربي. عناوين العربي: Readex Pro في
   الفاتح «أ» وChanga في الليلي «ب»، بالوزنين 600 و700 فقط. الترتيب في مجموعات globals.css. */
const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-ibm-plex-sans-arabic",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const readexPro = Readex_Pro({
  variable: "--font-readex-pro",
  subsets: ["arabic"],
  weight: ["600", "700"],
});

const changa = Changa({
  variable: "--font-changa",
  subsets: ["arabic"],
  weight: ["600", "700"],
  // يُحمَّل حين يُستعمل فقط (الوضع الليلي)، فلا يزاحم خطوط الفاتح في أول تحميل
  preload: false,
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
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${barlow.variable} ${barlowCondensed.variable} ${ibmPlexSansArabic.variable} ${readexPro.variable} ${changa.variable} h-full antialiased`}
    >
      <head>
        {/* يطبّق الوضع المحفوظ قبل أول رسم لتفادي وميض الوضع الخاطئ */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* سمات الحركة قبل أول رسم — حالة البداية تُرسم مباشرة بلا وميض (src/lib/motion.ts) */}
        <script dangerouslySetInnerHTML={{ __html: MOTION_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {/* أول ما يصله مستخدم لوحة المفاتيح: يتخطى الرأس إلى محتوى الصفحة */}
        <a href="#main" className="skip-link">
          انتقل إلى المحتوى
        </a>
        <LocalDataCleanup />
        <FocusReveal />
        <ViewportGuard />
        <ChromeGate>
          <SiteHeader />
        </ChromeGate>
        {children}
        <ChromeGate>
          <SiteFooter site={site} />
        </ChromeGate>
      </body>
    </html>
  );
}
