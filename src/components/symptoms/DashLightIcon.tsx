import type { ReactElement } from "react";
import type { DashLightSymbol } from "@/lib/data";

/**
 * رموز لمبات الطبلون العامة (بلا شعار أي شركة) — رسم خاص على شبكة 48، بخط 2.5 ولون النص الحالي
 * فتأخذ لون اللمبة من بلاطتها. زخرفية دائماً: اسم اللمبة مكتوب بجانبها.
 */
const DOT = { stroke: "none", fill: "currentColor" } as const;

const SYMBOLS: Record<DashLightSymbol, ReactElement> = {
  battery: (
    <>
      <rect x="7" y="16" width="34" height="21" rx="2.5" />
      <path d="M13 16v-5h6v5M29 16v-5h6v5" />
      <path d="M13 26h6M29 26h6M32 23v6" />
    </>
  ),
  engine: (
    <>
      <path d="M14 15h16l4 4h4v5h3v-3h3v14h-3v-3h-3v4h-9l-4 4H14v-6h-4v3H7V20h3v3h4z" />
      <path d="M17 9.5h11M22.5 9.5V15" />
    </>
  ),
  temperature: (
    <>
      <path d="M24 6v20M24 10.5h7M24 16.5h7" />
      <circle cx="24" cy="29.5" r="4" {...DOT} />
      <path d="M5 32.5q3.25-3.5 6.5 0t6.5 0M30 32.5q3.25-3.5 6.5 0t6.5 0" />
      <path d="M5 40.5q4.75-4 9.5 0t9.5 0 9.5 0 9.5 0" />
    </>
  ),
  oil: (
    <>
      <path d="M14 23h14l10-6.5 5 2-11 8.5-4 9.5H14z" />
      <path d="M18.5 18h7M22 18v5" />
      <path d="M14 26.5H9a3.5 3.5 0 0 1 0-7h3" />
      <path d="M42 25.5c-1.7 2.5-2.5 4-2.5 5.2a2.5 2.5 0 0 0 5 0c0-1.2-.8-2.7-2.5-5.2z" {...DOT} />
    </>
  ),
  brakes: (
    <>
      <circle cx="24" cy="24" r="12" />
      <path d="M24 17v8.5" />
      <circle cx="24" cy="30.5" r="1.7" {...DOT} />
      <path d="M8 11.5a20.5 20.5 0 0 0 0 25M40 11.5a20.5 20.5 0 0 1 0 25" />
    </>
  ),
  abs: (
    <>
      <circle cx="24" cy="24" r="13" />
      <path d="M8 11.5a20.5 20.5 0 0 0 0 25M40 11.5a20.5 20.5 0 0 1 0 25" />
      <g strokeWidth="2">
        <path d="m14.5 28 3-8 3 8M15.6 25.3h3.8" />
        <path d="M23 20v8h2.4a2 2 0 0 0 0-4H23h2a2 2 0 0 0 0-4z" />
        <path d="M33.3 21.3c-.6-.8-1.5-1.3-2.5-1.3-1.3 0-2.3.8-2.3 2 0 2.6 5 1.4 5 4 0 1.2-1.1 2-2.5 2-1.1 0-2.1-.5-2.7-1.4" />
      </g>
    </>
  ),
  airbag: (
    <>
      <circle cx="32.5" cy="9.5" r="4.5" {...DOT} />
      <path d="M33 18.5 29 32H17l-4 9.5" strokeWidth="3" />
      <circle cx="16" cy="19.5" r="8" />
    </>
  ),
  "tyre-pressure": (
    <>
      <path d="M16.5 7.5C15 11.5 7.5 16 7.5 25.5c0 4.7 1.8 8.5 4.5 11.5h24c2.7-3 4.5-6.8 4.5-11.5C40.5 16 33 11.5 31.5 7.5" />
      <path d="M13 37v4M18.5 37v4M24 37v4M29.5 37v4M35 37v4" />
      <path d="M24 15v10.5" />
      <circle cx="24" cy="30.5" r="1.7" {...DOT} />
    </>
  ),
};

export function DashLightIcon({ symbol, size = 44 }: { symbol: DashLightSymbol; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SYMBOLS[symbol]}
    </svg>
  );
}
