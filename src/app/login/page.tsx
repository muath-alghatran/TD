import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { AppBar } from "@/components/shell/AppBar";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { DEMO_CODE } from "@/lib/demo/auth";

export const metadata: Metadata = pageMetadata({
  title: "الدخول",
  description: "ادخل برقم جوالك لترسل طلباتك في ترست درايف وتتابعها من «طلباتي».",
  path: "/login",
  noindex: true,
});

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <>
      <AppBar title="الدخول" />
      <DemoBanner>
        كود التحقق <b className="t-data">{DEMO_CODE}</b>
      </DemoBanner>
      <main className="screen">
        <div className="page narrow">
          <LoginScreen next={typeof next === "string" ? next : undefined} />
        </div>
      </main>
    </>
  );
}
