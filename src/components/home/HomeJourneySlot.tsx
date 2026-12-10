"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useMyRequests } from "@/lib/demo/hooks";
import { isActive } from "@/lib/demo/stages";
import { RoadJourney } from "./RoadJourney";
import { WireNode } from "./WireNode";

/**
 * خانة واحدة تحت شريط «زرنا في المركز»: الطلب النشط لا يُعرف على الخادم (بيانات الجهاز)،
 * فيُرسم طريق الزائر أولاً، ثم يتلاشى إلى بطاقة الطلب النشط إن كان العميل داخلاً وعنده طلب
 * قائم — في الخلية نفسها وبارتفاع محجوز للحالتين، فلا يُزاح ما تحتها.
 *
 * كود بطاقة الطلب النشط (العدّاد وقائمة الخدمات وصياغة الموعد) يُنزَّل حين يلزم عرضها فقط
 * (برومت v2.1 §8): الزائر بلا طلب قائم لا يحمله. وطريق الزائر يبقى ظاهراً حتى يصل الكود،
 * فلا تظهر الخانة فارغة بين الحالتين.
 */
export function HomeJourneySlot() {
  const requests = useMyRequests();
  const wanted = requests.some(isActive);
  const [ActiveRequest, setActiveRequest] = useState<ComponentType | null>(null);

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

  const hasActive = wanted && ActiveRequest !== null;

  return (
    <div className={`journey-slot${hasActive ? " has-order" : ""}`}>
      <div className="journey-layer" inert={hasActive} aria-hidden={hasActive || undefined}>
        <RoadJourney hidden={hasActive} />
      </div>
      {hasActive && ActiveRequest && (
        <div className="journey-layer journey-layer-in">
          <ActiveRequest />
        </div>
      )}
      {/* عقدة السلك (الليلي): آخر الجزء الكهرماني، وتنبض والطلب حي. بعد الطبقتين حتى تبقى الأولى :first-child */}
      <WireNode kind="live" />
    </div>
  );
}
