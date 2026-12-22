"use client";

import { useEffect, useState } from "react";
import type { DeadlineSettings } from "@/lib/domain/deadlines";
import { RoadJourney } from "./RoadJourney";
import { useHomeRequests } from "./useHomeRequests";
import { WireNode } from "./WireNode";

/**
 * خانة واحدة تحت شريط «زرنا في المركز»: الطلب النشط لا يُعرف على الخادم (بيانات الحساب)،
 * فيُرسم طريق الزائر أولاً، ثم يتلاشى إلى بطاقة الطلب النشط إن كان العميل داخلاً وعنده طلب
 * قائم — في الخلية نفسها وبارتفاع محجوز للحالتين، فلا يُزاح ما تحتها.
 *
 * كود بطاقة الطلب النشط (العدّاد وقائمة الخدمات وصياغة الموعد) يُنزَّل حين يلزم عرضها فقط
 * (برومت v2.1 §8): الزائر بلا طلب قائم لا يحمله. وطريق الزائر يبقى ظاهراً حتى يصل الكود،
 * فلا تظهر الخانة فارغة بين الحالتين.
 */
type ActiveRequestComponent = typeof import("./ActiveRequest").ActiveRequest;

export function HomeJourneySlot({ deadlines }: { deadlines: DeadlineSettings }) {
  const home = useHomeRequests();
  const request = home?.active ?? null;
  const wanted = request !== null;
  const [ActiveRequest, setActiveRequest] = useState<ActiveRequestComponent | null>(null);

  useEffect(() => {
    if (!wanted || ActiveRequest) return;
    let alive = true;
    void import("./ActiveRequest").then((mod) => {
      if (alive) setActiveRequest(() => mod.ActiveRequest);
    });
    return () => {
      alive = false;
    };
  }, [wanted, ActiveRequest]);

  const hasActive = request !== null && ActiveRequest !== null;

  return (
    <div className={`journey-slot${hasActive ? " has-order" : ""}`}>
      <div className="journey-layer" inert={hasActive} aria-hidden={hasActive || undefined}>
        <RoadJourney hidden={hasActive} />
      </div>
      {request && ActiveRequest && (
        <div className="journey-layer journey-layer-in">
          <ActiveRequest request={request} others={Math.max(0, (home?.activeCount ?? 1) - 1)} deadlines={deadlines} />
        </div>
      )}
      {/* عقدة السلك (الليلي): آخر الجزء الكهرماني، وتنبض والطلب حي. بعد الطبقتين حتى تبقى الأولى :first-child */}
      <WireNode kind="live" />
    </div>
  );
}
