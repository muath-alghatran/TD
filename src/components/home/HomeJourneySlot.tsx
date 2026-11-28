"use client";

import { useMyRequests } from "@/lib/demo/hooks";
import { isActive } from "@/lib/demo/stages";
import { ActiveRequest } from "./ActiveRequest";
import { RoadJourney } from "./RoadJourney";
import { WireNode } from "./WireNode";

/**
 * خانة واحدة تحت شريط «زرنا في المركز»: الطلب النشط لا يُعرف على الخادم (بيانات الجهاز)،
 * فيُرسم طريق الزائر أولاً، ثم يتلاشى إلى بطاقة الطلب النشط إن كان العميل داخلاً وعنده طلب
 * قائم — في الخلية نفسها وبارتفاع محجوز للحالتين، فلا يُزاح ما تحتها.
 */
export function HomeJourneySlot() {
  const requests = useMyRequests();
  const hasActive = requests.some(isActive);

  return (
    <div className={`journey-slot${hasActive ? " has-order" : ""}`}>
      <div className="journey-layer" inert={hasActive} aria-hidden={hasActive || undefined}>
        <RoadJourney hidden={hasActive} />
      </div>
      {hasActive && (
        <div className="journey-layer journey-layer-in">
          <ActiveRequest />
        </div>
      )}
      {/* عقدة السلك (الليلي): آخر الجزء الكهرماني، وتنبض والطلب حي. بعد الطبقتين حتى تبقى الأولى :first-child */}
      <WireNode kind="live" />
    </div>
  );
}
