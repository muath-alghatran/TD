import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { BackRow } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { TabBar } from "@/components/shell/TabBar";
import { PageTransition } from "@/components/shell/PageTransition";
import { loginHint } from "@/lib/actions/auth";
import { toClientCustomer } from "@/lib/db/auth/customer-flow";
import { getSession } from "@/lib/db/session";

export const metadata: Metadata = pageMetadata({
  title: "الدخول",
  description: "ادخل برقم جوالك لترسل طلباتك في ترست درايف وتتابعها من «طلباتي».",
  path: "/login",
  noindex: true,
});

/**
 * قالب الدخول (docs/brief-v1.2.md §4.15): رأس «الدخول» · شريط البيئة · مؤشر الخطوتين · البطاقة. عنوان
 * الصفحة h1 داخل البطاقة، فعنوان الرأس نص عادي. الصفحة ديناميكية (‎?next=‎ والجلسة)، وproxy يجدّد
 * جلسة Supabase قبلها.
 */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [{ next }, session, hint] = await Promise.all([searchParams, getSession(), loginHint()]);
  const initialUser = session.kind === "customer" ? toClientCustomer(session.customer) : null;
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <BackRow label="الدخول" />
        <main id="main" className="screen has-tabbar">
          <div className="page login-col">
            <DemoBanner bare />
            <LoginScreen next={typeof next === "string" ? next : undefined} initialUser={initialUser} hint={hint} />
          </div>
        </main>
      </PageTransition>
      <TabBar />
    </>
  );
}
