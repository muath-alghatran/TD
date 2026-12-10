import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { TabBar } from "@/components/shell/TabBar";
import { DEMO_CODE } from "@/lib/demo/auth";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "الدخول",
  description: "ادخل برقم جوالك لترسل طلباتك في ترست درايف وتتابعها من «طلباتي».",
  path: "/login",
  noindex: true,
});

/**
 * قالب الدخول (docs/brief-v1.2.md §4.15): رأس «الدخول» · شريط العرض التجريبي · مؤشر الخطوتين ·
 * البطاقة. عنوان الصفحة h1 داخل البطاقة، فعنوان الرأس نص عادي.
 */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <BackRow label="الدخول" />
        <main id="main" className="screen has-tabbar">
          <div className="page login-col">
            <DemoBanner bare code={DEMO_CODE} />
            <LoginScreen next={typeof next === "string" ? next : undefined} />
          </div>
        </main>
      </PageTransition>
      <TabBar />
    </>
  );
}
