"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { signOut } from "@/lib/demo/auth";
import { useDemoUser } from "@/lib/demo/hooks";
import { useHydrated } from "@/lib/local-store";
import { LoginPanel } from "./LoginPanel";

/** مسار داخلي آمن للرجوع بعد الدخول — لا روابط خارجية */
export function safeNext(next: string | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/orders";
}

/** /login: الدخول برقم الجوال ثم الرجوع لنفس المكان (‎?next=‎)، أو «أنت داخل» إن كان داخلاً */
export function LoginScreen({ next }: { next?: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const user = useDemoUser();
  const target = safeNext(next);

  if (hydrated && user) {
    return (
      <div className="card login-card login-in">
        <div className="login-head">
          <span className="tile-ic login-ic">
            <Icon name="user" size={26} strokeWidth={1.75} />
          </span>
          <div className="login-head-text">
            <h1 className="login-title">أنت داخل باسم {user.name}</h1>
            <p className="login-sub">
              رقمك{" "}
              <span className="t-data" translate="no">
                {user.phone}
              </span>
            </p>
          </div>
        </div>
        <div className="login-in-actions">
          <Link href={target} className="btn btn-primary btn-lg">
            كمّل
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </Link>
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => void signOut()}>
            <Icon name="logOut" size={18} />
            خروج
          </button>
        </div>
      </div>
    );
  }

  return <LoginPanel onDone={() => router.replace(target)} intro="عشان ترسل طلباتك وتتابعها من «طلباتي»." />;
}
