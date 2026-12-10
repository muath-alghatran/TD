"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PromiseCountdown } from "@/components/orders/PromiseCountdown";
import { RoadTrack } from "@/components/orders/RoadTrack";
import { RequestServices } from "@/components/requests/RequestServices";
import { Icon } from "@/components/ui/Icon";
import { requestProgress, CUSTOMER_STAGE_LABEL, isActive } from "@/lib/demo/stages";
import { useMyRequests } from "@/lib/demo/hooks";
import { markJourneyPlayed } from "@/lib/motion";
import { requestWhen } from "@/lib/request-format";
import { useRunWhenVisible } from "@/lib/use-run-when-visible";

/**
 * بلوك الطلب النشط (docs/brief-v1.2.md §4.6) من المخزن التجريبي إذا العميل داخل: شارة الحالة
 * الحية ورمز الطلب · الخدمة والسيارة · العدّاد والطلب «تحت المراجعة» (وسطر الموعد لباقي
 * المراحل) · المسار · باقي الطلبات وزر «تابع طلبك». لا يظهر بلا دخول أو بلا طلب قائم.
 */
export function ActiveRequest() {
  const requests = useMyRequests();
  const ref = useRef<HTMLElement>(null);
  const [running, setRunning] = useState(false);
  const active = requests.filter(isActive);

  useRunWhenVisible(ref, "journey", () => setRunning(true), active.length > 0);

  // بعد أن يُرسم .is-running لا قبله — وإلا ظهر إطار بالحالة النهائية بين التغييرين
  useEffect(() => {
    if (running) markJourneyPlayed();
  }, [running]);

  if (active.length === 0) return null;

  const request = active[0];
  const progress = requestProgress(request);
  const others = active.length - 1;
  const when = requestWhen(request);

  return (
    <section ref={ref} className="steel block run is-live" aria-label="طلبك النشط">
      <div className="run-top">
        <span className="live-badge">
          <span className="live-dot" aria-hidden="true" />
          {CUSTOMER_STAGE_LABEL[request.stage]}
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

      {request.stage === "requested" ? (
        <PromiseCountdown createdAt={request.created_at} />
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
          {others === 0 && "عرض تجريبي"}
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
