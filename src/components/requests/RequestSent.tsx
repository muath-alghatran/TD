"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import type { RequestRow } from "@/lib/demo/types";

/**
 * بعد الإرسال: «وصل طلبك» والوعد بالرد، ورمز الطلب، وزر «عرض طلباتي». التركيز ينتقل للعنوان
 * فيقرؤه قارئ الشاشة مباشرة.
 */
export function RequestSent({ request, say, onAnother, anotherLabel }: { request: RequestRow; say: string; onAnother?: () => void; anotherLabel?: string }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <section className="card sent" aria-labelledby="sent-title">
      <span className="tile-ic sent-ic">
        <Icon name="check" size={26} strokeWidth={2} />
      </span>
      {/* h2: الصفحة التي تعرضه لها h1 في رأسها أو في واجهتها */}
      <h2 id="sent-title" ref={titleRef} tabIndex={-1} className="sent-title">
        وصل طلبك
      </h2>
      <p className="sent-say">{say}</p>
      <dl className="sent-meta">
        <div>
          <dt>رقم الطلب</dt>
          <dd className="t-data">{request.code}</dd>
        </div>
        <div>
          <dt>الحالة</dt>
          <dd>تحت المراجعة</dd>
        </div>
      </dl>
      <div className="sent-actions">
        <Link href={`/orders/${request.id}`} className="btn btn-primary btn-lg">
          عرض طلباتي
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
        {onAnother && (
          <button type="button" className="btn btn-secondary btn-lg" onClick={onAnother}>
            {anotherLabel ?? "طلب ثاني"}
          </button>
        )}
      </div>
    </section>
  );
}
