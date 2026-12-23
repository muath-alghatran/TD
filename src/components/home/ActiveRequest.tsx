"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { RoadTrack } from "@/components/orders/RoadTrack";
import { RequestServices } from "@/components/requests/RequestServices";
import { Icon } from "@/components/ui/Icon";
import { replyDueText } from "@/components/requests/reply-promise";
import type { HomeRequest } from "@/lib/actions/requests";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import { CUSTOMER_STAGE_LABELS } from "@/lib/domain/transitions";
import { markJourneyPlayed } from "@/lib/motion";
import { requestWhen } from "@/lib/request-format";
import { useRunWhenVisible } from "@/lib/use-run-when-visible";
import { homeProgress } from "./home-progress";

/**
 * بلوك الطلب النشط (docs/brief-v1.2.md §4.6) لأحدث طلب قائم للعميل الداخل، من القاعدة بجلسته: شارة
 * الحالة الحية ورمز الطلب · الخدمة والسيارة · موعد الرد الفعلي والطلب «تحت المراجعة» («نرد قبل السبت
 * 11:00» من وقت الإرسال وإعدادات الدوام)، وسطر الموعد لباقي المراحل · المسار · باقي الطلبات وزر «تابع
 * طلبك». يستقبل الطلب من HomeJourneySlot ولا يُرسم بلا طلب قائم.
 */
export function ActiveRequest({ request, others, deadlines }: { request: HomeRequest; others: number; deadlines: DeadlineSettings }) {
  const ref = useRef<HTMLElement>(null);
  const [running, setRunning] = useState(false);

  useRunWhenVisible(ref, "journey", () => setRunning(true), true);

  // بعد أن يُرسم .is-running لا قبله — وإلا ظهر إطار بالحالة النهائية بين التغييرين
  useEffect(() => {
    if (running) markJourneyPlayed();
  }, [running]);

  const progress = homeProgress(request.stage);
  const when = requestWhen({ ...request, stage: request.stage });
  const waiting = request.stage === "requested" || request.stage === "awaiting_data";
  const due = waiting
    ? replyDueText({ submitted_at: request.submitted_at, paused_ms: request.paused_ms, awaiting_since: request.awaiting_since }, deadlines)
    : null;

  return (
    <section ref={ref} className="steel block run is-live" aria-label="طلبك النشط">
      <div className="run-top">
        <span className="live-badge">
          <span className="live-dot" aria-hidden="true" />
          {CUSTOMER_STAGE_LABELS[request.stage]}
        </span>{" "}
        <span className="run-code" translate="no">
          {request.code}
        </span>
      </div>

      <div className="run-what">
        <span className="run-kicker">طلبك النشط</span>{" "}
        <h2 className="run-title">{request.service_label}</h2>{" "}
        <span className="run-vehicle">{request.vehicle_label}</span>
        <RequestServices request={request} variant="lines" />
      </div>

      {due ? (
        <p className="cell run-when">{due}{request.awaiting_since === null && " على واتساب"}</p>
      ) : (
        when && <p className="cell run-when">{when}</p>
      )}

      <RoadTrack
        stages={progress.stages}
        currentIndex={progress.currentIndex}
        delivered={progress.delivered}
        motion="progress"
        running={running}
        live
      />

      <div className="run-foot">
        <span className="run-others">
          {others === 0 && "طلب واحد قائم"}
          {others === 1 && "ومعه طلب آخر"}
          {others === 2 && "ومعه طلبان آخران"}
          {others > 2 && `ومعه ${others} طلبات أخرى`}
        </span>{" "}
        <Link href={`/orders/${request.id}`} className="btn btn-primary run-go">
          تابع طلبك
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
      </div>
    </section>
  );
}
