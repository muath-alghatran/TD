"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CartLink } from "@/components/cart/CartLink";
import { Icon, type IconName } from "@/components/ui/Icon";

/** icon: null = تبويب السلة (أيقونته وعدّاده في CartLink) */
const TABS: { href: string; label: string; icon: IconName | null }[] = [
  { href: "/", label: "الرئيسية", icon: "house" },
  { href: "/cart", label: "السلة", icon: null },
  { href: "/orders", label: "طلباتي", icon: "route" },
  { href: "/garage", label: "كراجي", icon: "warehouse" },
  { href: "/about", label: "عن TD", icon: "shield" },
];

/** شريط التبويبات الخمسة (1a، ومعه السلة بعدّادها من برومت v3.0 §4.3): خط فولاذي فوق التبويب الحالي */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav className="tabbar" aria-label="التنقل الرئيسي">
      <div className="tabbar-in tabs-5">
        {TABS.map((tab) => {
          const active = tab.href === "/" ? pathname === "/" : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          if (tab.icon === null) return <CartLink key={tab.href} variant="tab" active={active} />;
          return (
            <Link key={tab.href} href={tab.href} className="tab" aria-current={active ? "page" : undefined}>
              <Icon name={tab.icon} size={22} />
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
