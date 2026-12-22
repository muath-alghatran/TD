import { formatSar } from "@/lib/money";

/** مبلغ بالريال بأرقام لاتينية، أو النص البديل («بعد التأكيد») حين يكون null */
export function Money({ halalas, pending = "بعد التأكيد", className }: { halalas: number | null; pending?: string; className?: string }) {
  if (halalas === null) return <span className={className}>{pending}</span>;
  return (
    <span className={className}>
      <b className="t-data">{formatSar(halalas)}</b> ر.س
    </span>
  );
}
