"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { ClientCustomer, LoginHint } from "@/lib/db/auth/types";
import { LoginMark } from "./LoginMark";
import { LoginPanel } from "./LoginPanel";
import { hasAuthHint, refreshCustomer, setCustomer, signOutCustomer, useCustomerState } from "./session-client";

/** مسار داخلي آمن للرجوع بعد الدخول — لا روابط خارجية */
export function safeNext(next: string | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") && !next.includes("\\") ? next : "/orders";
}

/**
 * /login: الدخول برقم الجوال ثم الرجوع لنفس المكان (‎?next=‎)، أو «أنت داخل» إن كان داخلاً. الصفحة تقرأ
 * الجلسة في الخادم (initialUser) فلا وميض، ثم يتابع المخزن الدخول والخروج في المتصفح.
 */
export function LoginScreen({ next, initialUser, hint }: { next?: string; initialUser: ClientCustomer | null; hint: LoginHint | null }) {
  const router = useRouter();
  const { ready, user: storeUser } = useCustomerState();
  /** دخل من هذه الصفحة للتو: تبقى لوحة الدخول بحالة النجاح حتى الانتقال */
  const [entered, setEntered] = useState(false);
  const target = safeNext(next);
  const user = ready ? storeUser : initialUser;

  // داخل في الخادم بلا علامة على الجهاز (حُذفت): يسأل الخادم فيرجع العلامة ويتحدث زر الحساب
  useEffect(() => {
    if (initialUser && !hasAuthHint()) void refreshCustomer();
  }, [initialUser]);

  if (user && !entered) {
    return (
      <div className="card login-card login-in">
        <div className="login-head">
          <LoginMark icon="user" />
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
          <button
            type="button"
            className="btn btn-secondary btn-lg"
            onClick={async () => {
              await signOutCustomer();
              router.refresh();
            }}
          >
            <Icon name="logOut" size={18} />
            خروج
          </button>
        </div>
      </div>
    );
  }

  return (
    <LoginPanel
      hint={hint}
      intro="عشان ترسل طلباتك وتتابعها من «طلباتي»."
      onDone={(customer) => {
        setEntered(true);
        setCustomer(customer);
        router.replace(target);
      }}
    />
  );
}
