"use client";

import { useState } from "react";
import { ServicePicker } from "@/components/requests/ServicePicker";
import type { ServiceGroup } from "@/lib/data/services";

/**
 * عينة دليل التصميم لخانة «الخدمة» في الحجز: المكوّن الحقيقي نفسه بخدمتين و«أخرى» مختارة،
 * فتظهر بطاقات الاختيار المتعدد وشرائح «اخترت» بأزرار حذفها وخانة «اكتب المشكلة».
 */
export function ServicePickerSample({ groups, priceLine, initial }: { groups: ServiceGroup[]; priceLine: string; initial: string[] }) {
  const [picked, setPicked] = useState<string[]>(initial);
  const [problem, setProblem] = useState("صوت طقطقة من قدام مع المطبات");
  return (
    <ServicePicker
      groups={groups}
      priceLine={priceLine}
      picked={picked}
      onPickedChange={setPicked}
      problem={problem}
      onProblemChange={setProblem}
      showErrors
    />
  );
}
