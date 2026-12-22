"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadCart } from "@/lib/actions/cart";
import { cartLineKey, toCartItem, type CartLine } from "@/lib/db/orders/cart";
import type { OrderTables } from "@/lib/db/orders/preview";

export type OrderTablesState =
  /** السلة فاضية أو لم تجهز بعد: لا حاجة للجداول */
  | { status: "idle"; tables: null; retry: () => void }
  | { status: "loading"; tables: null; retry: () => void }
  | { status: "ready"; tables: OrderTables; retry: () => void }
  | { status: "failed"; tables: null; retry: () => void };

/**
 * جداول معاينة السلة من الخادم (أسماء القطع وأسعارها وأهلية شحنها والمدن والرسوم): تُقرأ مرة لمجموعة
 * البنود، ولا تتجدد بتغيير الكمية (الحساب كله في المتصفح بدوال src/lib/domain نفسها). enabled=false
 * قبل جاهزية السلة على الجهاز.
 */
export function useOrderTables(items: readonly CartLine[], enabled: boolean): OrderTablesState {
  const signature = enabled
    ? items
        .map((i) => cartLineKey(i))
        .sort()
        .join("\n")
    : "";
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const [result, setResult] = useState<{ signature: string; tables: OrderTables | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!signature) return;
    let alive = true;
    loadCart(itemsRef.current.map(toCartItem))
      .then((res) => {
        if (alive) setResult({ signature, tables: res.ok ? res.tables : null });
      })
      .catch(() => {
        if (alive) setResult({ signature, tables: null });
      });
    return () => {
      alive = false;
    };
  }, [signature, attempt]);

  if (!signature) return { status: "idle", tables: null, retry };
  if (!result || result.signature !== signature) return { status: "loading", tables: null, retry };
  return result.tables ? { status: "ready", tables: result.tables, retry } : { status: "failed", tables: null, retry };
}
