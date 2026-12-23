"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface TabItem {
  key: string;
  label: ReactNode;
  /** عدد بجانب الاسم (اختياري) */
  count?: number | null;
  content: ReactNode;
}

/**
 * تبويبات داخل الصفحة (WAI-ARIA tabs): Tab يدخل التبويب المختار مرة واحدة، والأسهم تنقل بينها بحسب
 * اتجاه الصفحة (في RTL السهم الأيسر للتالي)، وHome/End للأول والأخير. محتوى التبويب المختار وحده
 * يُرسم. للتنقل بين صفحات (روابط) استعمل TabLinks.
 *
 *   <Tabs label="أقسام الطلب" items={[{ key: "items", label: "البنود", content: … }, …]} />
 *
 * - value/onChange للتحكم من الخارج (مثلاً مزامنة ?tab= في الرابط)، أو defaultValue.
 */
export function Tabs({
  label,
  items,
  value,
  defaultValue,
  onChange,
}: {
  label: string;
  items: readonly TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (key: string) => void;
}) {
  const base = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [inner, setInner] = useState(defaultValue ?? items[0]?.key ?? "");
  const current = value ?? inner;

  function select(key: string) {
    if (value === undefined) setInner(key);
    onChange?.(key);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const nextKey = rtl ? "ArrowLeft" : "ArrowRight";
    const prevKey = rtl ? "ArrowRight" : "ArrowLeft";
    let target = -1;
    if (e.key === nextKey) target = (index + 1) % items.length;
    else if (e.key === prevKey) target = (index - 1 + items.length) % items.length;
    else if (e.key === "Home") target = 0;
    else if (e.key === "End") target = items.length - 1;
    if (target < 0) return;
    e.preventDefault();
    select(items[target].key);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
  }

  const id = (kind: "tab" | "panel", key: string) => `${base}-${kind}-${key}`;

  return (
    <div className="adm-tabs">
      <div ref={listRef} role="tablist" aria-label={label} className="adm-tablist">
        {items.map((item, index) => {
          const selected = item.key === current;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              id={id("tab", item.key)}
              aria-selected={selected}
              aria-controls={id("panel", item.key)}
              tabIndex={selected ? 0 : -1}
              className="adm-tab"
              onClick={() => select(item.key)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              {item.label}
              {item.count != null ? <span className="adm-count">{item.count}</span> : null}
            </button>
          );
        })}
      </div>
      {items.map((item) => (
        <div
          key={item.key}
          role="tabpanel"
          id={id("panel", item.key)}
          aria-labelledby={id("tab", item.key)}
          hidden={item.key !== current}
          tabIndex={0}
          className="adm-tabpanel"
        >
          {item.key === current ? item.content : null}
        </div>
      ))}
    </div>
  );
}
