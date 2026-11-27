"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { RoadTrack } from "@/components/orders/RoadTrack";
import { Icon } from "@/components/ui/Icon";
import { requestProgress, CUSTOMER_STAGE_LABEL, KIND_LABEL, isActive } from "@/lib/demo/stages";
import { useMyRequests } from "@/lib/demo/hooks";
import { toArabicDigits } from "@/lib/format";
import { markJourneyPlayed } from "@/lib/motion";
import { requestWhen } from "@/lib/request-format";
import { useRunWhenVisible } from "@/lib/use-run-when-visible";

/**
 * بطاقة الطلب النشط من المخزن التجريبي إذا العميل داخل — على الطريق نفسه: المنجزات تمتلئ
 * متتالية والدرع يتوقف عند مرحلته مرة في الجلسة. لا تظهر بلا دخول أو بلا طلب قائم.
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
    <section ref={ref} className="steel" aria-label="طلبك النشط">
      <div className="page run">
        <div className="flex items-center justify-between gap-3" style={{ fontSize: 13, color: "var(--muted)" }}>
          <span>
            طلبك النشط: {KIND_LABEL[request.kind]} لسيارة {request.vehicle_label}
          </span>
          <span className="t-data" style={{ fontSize: 12, fontWeight: 500, letterSpacing: "0.06em" }}>
            {request.code}
          </span>
        </div>

        <div className="run-when">
          <span className="t-disp run-status">{CUSTOMER_STAGE_LABEL[request.stage]}</span>
          <span className="run-service">{request.service_label}</span>
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 6 }}>{when}</div>

        <RoadTrack
          stages={progress.stages}
          currentIndex={progress.currentIndex}
          delivered={progress.delivered}
          motion="progress"
          running={running}
        />

        <div className="run-foot">
          <span style={{ color: "var(--muted)" }}>
            {others === 0 && "عرض تجريبي"}
            {others === 1 && "ومعه طلب آخر"}
            {others === 2 && "ومعه طلبان آخران"}
            {others > 2 && `ومعه ${toArabicDigits(others)} طلبات أخرى`}
          </span>
          <Link href={`/orders/${request.id}`} className="sec-link">
            تابع طلبك
            <Icon name="chevronLeft" size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
