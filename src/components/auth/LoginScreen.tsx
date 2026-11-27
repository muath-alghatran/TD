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
      <div className="blueprint empty" style={{ marginTop: 20 }}>
        <span className="box-ic">
          <Icon name="user" size={22} />
        </span>
        <div className="t-disp" style={{ fontSize: 19 }}>
          أنت داخل باسم {user.name}
        </div>
        <p>
          رقمك <span className="t-data">{user.phone}</span>
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Link href={target} className="btn btn-primary">
            كمّل
            <Icon name="chevronLeft" size={16} />
          </Link>
          <button type="button" className="btn btn-secondary" onClick={() => void signOut()}>
            <Icon name="logOut" size={18} />
            خروج
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 20 }}>
      <LoginPanel onDone={() => router.replace(target)} intro="ادخل برقم جوالك عشان ترسل طلباتك وتتابعها من «طلباتي»." />
    </div>
  );
}
