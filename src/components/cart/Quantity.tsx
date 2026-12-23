"use client";

import { Icon } from "@/components/ui/Icon";
import { CART_MAX_QUANTITY } from "@/lib/db/orders/cart";
import { CartIcon } from "./CartIcon";

/**
 * عدّاد الكمية (1 إلى 20): زرّان 44×44 بينهما الرقم. الزران باسميهما («نقّص الكمية» و«زد الكمية»)، والرقم
 * يُعلَن لقارئ الشاشة عند تغيّره. label اسم المجموعة («كمية دينمو»).
 */
export function Quantity({ value, onChange, label, max = CART_MAX_QUANTITY }: { value: number; onChange: (next: number) => void; label: string; max?: number }) {
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" className="icon-btn qty-btn" aria-label="نقّص الكمية" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <CartIcon name="minus" size={18} strokeWidth={2} />
      </button>
      <output className="qty-n t-data" aria-live="polite">
        {value}
      </output>
      <button type="button" className="icon-btn qty-btn" aria-label="زد الكمية" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Icon name="plus" size={18} strokeWidth={2} />
      </button>
    </div>
  );
}
