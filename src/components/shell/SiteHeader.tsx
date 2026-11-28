"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Wordmark } from "@/components/brand/Brand";
import { ThemeToggle } from "./ThemeToggle";
import { UserMenu } from "./UserMenu";

const LINKS: { href: string; label: string }[] = [
  { href: "/", label: "الرئيسية" },
  { href: "/parts", label: "قطع الكهرباء" },
  { href: "/booking", label: "حجز موعد" },
  { href: "/keys", label: "متجر المفاتيح" },
  { href: "/orders", label: "طلباتي" },
  { href: "/garage", label: "كراجي" },
  { href: "/about", label: "عن TD" },
];

/**
 * الرأس العلوي على الكمبيوتر (lg، 1024 فأكثر): الشعار والروابط والدخول. على الجوال والآيباد
 * يبقى الشريط السفلي، والرأس مخفي بنقطة Tailwind لا بالتعرف على الجهاز.
 */
export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <div className="page site-header-in">
        <Link href="/" className="site-logo" aria-label="ترست درايف — الرئيسية">
          <Shield size={30} />
          <span className="wm-on-light">
            <Wordmark tone="dark" height={13} />
          </span>
          <span className="wm-on-dark">
            <Wordmark tone="light" height={13} />
          </span>
        </Link>
        <nav className="site-nav" aria-label="روابط الموقع">
          {LINKS.map((link) => {
            const active = link.href === "/" ? pathname === "/" : pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link key={link.href} href={link.href} className="site-nav-link" aria-current={active ? "page" : undefined}>
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="site-header-actions">
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
