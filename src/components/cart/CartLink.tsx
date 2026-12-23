"use client";

import Link from "next/link";
import { piecesWord } from "@/lib/db/orders/cart";
import { CartIcon } from "./CartIcon";
import { useCart, useCartSession } from "./cart-store";

/** «السلة»، أو «السلة، فيها 3 قطع» — اسم الزر لقارئ الشاشة */
export function cartLabel(count: number): string {
  return count > 0 ? `السلة، فيها ${piecesWord(count)}` : "السلة";
}

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="cart-count t-data" aria-hidden="true">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * مدخل السلة في الأشرطة (برومت v3.0 §4.3): أيقونة بعدّاد القطع واسم للزر. الرابط يُرسم من الخادم دائماً
 * بمكانه الثابت، والعدّاد شارة فوق الأيقونة تظهر بعد الترطيب بلا تحريك لما حولها. ومنه تتبع السلة جلسة
 * العميل (الدمج عند الدخول).
 *
 * - icon: زر أيقونة 44×44 في الشريط العلوي والرأس.
 * - tab: تبويب في الشريط السفلي باسمه الظاهر.
 */
export function CartLink({ variant = "icon", active = false }: { variant?: "icon" | "tab"; active?: boolean }) {
  useCartSession();
  const { count } = useCart();
  if (variant === "tab") {
    return (
      <Link href="/cart" className="tab cart-tab" aria-current={active ? "page" : undefined} aria-label={count > 0 ? cartLabel(count) : undefined}>
        <span className="cart-ic">
          <CartIcon size={22} />
          <CountBadge count={count} />
        </span>
        السلة
      </Link>
    );
  }
  return (
    <Link href="/cart" className="icon-btn cart-link" aria-label={cartLabel(count)}>
      <CartIcon size={20} />
      <CountBadge count={count} />
    </Link>
  );
}
