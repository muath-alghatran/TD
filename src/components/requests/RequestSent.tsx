"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import { CUSTOMER_STAGE_LABELS } from "@/lib/domain/transitions";
import type { SentRequest } from "@/lib/validation/requests";
import { replyDueText, replyRuleText } from "./reply-promise";

/**
 * بعد الإرسال: «وصل طلبك» وموعد الرد الفعلي بالقرار 10 («نرد قبل السبت 11:00» من وقت الإرسال في القاعدة
 * وإعدادات الدوام)، وتحته القاعدة نفسها، ورمز الطلب وحالته، وزر «عرض طلباتي» إلى صفحة الطلب. التركيز ينتقل للعنوان فيقرؤه
 * قارئ الشاشة مباشرة. الطلب الذي ينتظر بيانات العميل («بانتظار بيانات منك») عدّاده متوقف فلا موعد له.
 */
export function RequestSent({
  request,
  deadlines,
  say,
  onAnother,
  anotherLabel,
}: {
  request: SentRequest;
  /** إعدادات المهل من الإعدادات العامة (deadlineSettingsFrom) */
  deadlines: DeadlineSettings;
  say: string;
  onAnother?: () => void;
  anotherLabel?: string;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, []);

  const due = replyDueText(request, deadlines);
  const waiting = request.awaiting_since !== null;

  return (
    <section className="card sent" aria-labelledby="sent-title">
      <span className="tile-ic sent-ic">
        <Icon name="check" size={26} strokeWidth={2} />
      </span>
      {/* h2: الصفحة التي تعرضه لها h1 في رأسها أو في واجهتها */}
      <h2 id="sent-title" ref={titleRef} tabIndex={-1} className="sent-title">
        وصل طلبك
      </h2>
      <p className="cell sent-due">
        <Icon name="clock" size={18} />
        <span>
          <b className="sent-due-when">{due}</b>
          {!waiting && " على واتساب"}
        </span>
      </p>
      <p className="sent-say">{say}</p>
      {!waiting && <p className="sent-rule">{replyRuleText(deadlines)}.</p>}
      <dl className="sent-meta">
        <div>
          <dt>رقم الطلب</dt>
          <dd className="t-data" translate="no">
            {request.code}
          </dd>
        </div>
        <div>
          <dt>الحالة</dt>
          <dd>{CUSTOMER_STAGE_LABELS[request.stage]}</dd>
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
