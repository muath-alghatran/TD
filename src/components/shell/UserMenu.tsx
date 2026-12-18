"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { signOutCustomer, useCustomer } from "@/components/auth/session-client";
import { Icon } from "@/components/ui/Icon";

/** رابط الدخول مع الرجوع لنفس الصفحة بعده */
export function loginHref(next: string): string {
  return next && next !== "/login" ? `/login?next=${encodeURIComponent(next)}` : "/login";
}

/**
 * «دخول» أو اسم العميل، ومنه «طلباتي» و«خروج». قائمة details/summary تعمل بلوحة المفاتيح،
 * وتنغلق بالضغط خارجها أو بـ Escape أو بالانتقال لصفحة ثانية. العميل من مخزن الجلسة
 * (src/components/auth/session-client.ts): الزائر لا يسأل الخادم، والداخل يُسأل عنه مرة لكل تحميل.
 */
export function UserMenu({ compact = false }: { compact?: boolean }) {
  const user = useCustomer();
  const pathname = usePathname();
  const router = useRouter();
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    menu.open = false;
    function onDown(e: PointerEvent) {
      if (menu && !menu.contains(e.target as Node)) menu.open = false;
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && menu?.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pathname, user]);

  if (!user) {
    return (
      <Link href={loginHref(pathname)} className={compact ? "icon-btn user-login-ic" : "btn btn-secondary user-login"} aria-label={compact ? "دخول" : undefined}>
        <Icon name="user" size={18} />
        {!compact && "دخول"}
      </Link>
    );
  }

  return (
    <details ref={ref} className="user-menu">
      <summary className={compact ? "icon-btn" : "btn btn-secondary user-chip"} aria-label={compact ? `حساب ${user.name}` : undefined}>
        <Icon name="user" size={18} />
        {!compact && <span className="user-name">{user.name}</span>}
        {!compact && <Icon name="chevronDown" size={16} />}
      </summary>
      <div className="user-pop">
        <div className="user-pop-hd">
          <b>{user.name}</b>
          <span className="t-data">{user.phone}</span>
        </div>
        <Link href="/orders" className="user-pop-item">
          <Icon name="route" size={18} />
          طلباتي
        </Link>
        <button
          type="button"
          className="user-pop-item"
          onClick={async () => {
            await signOutCustomer();
            router.refresh();
          }}
        >
          <Icon name="logOut" size={18} />
          خروج
        </button>
      </div>
    </details>
  );
}
