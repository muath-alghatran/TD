/**
 * الدوام للعرض — من src/data/site.ts. الأوقات بيانات نظام فتُكتب بأرقام لاتينية
 * وبنظام ١٢ ساعة: «9:00 ص إلى 12:00 م».
 */
import type { OpeningPeriod } from "@/data/site";

const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/** «16:30» ← {time: "4:30", period: "م"} — لعرض الرقم معزولاً لاتينياً والفترة بعده */
export function clockParts(hhmm: string): { time: string; period: "ص" | "م" } {
  const [h, m] = hhmm.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { time: `${h12}:${String(m).padStart(2, "0")}`, period: h < 12 ? "ص" : "م" };
}

/** «16:30» ← «4:30 م» */
export function clock12(hhmm: string): string {
  const { time, period } = clockParts(hhmm);
  return `${time} ${period}`;
}

/** «كل الأيام عدا الجمعة» */
export function openDaysLabel(closedWeekdays: readonly number[]): string {
  if (closedWeekdays.length === 0) return "كل الأيام";
  return `كل الأيام عدا ${closedWeekdays.map((d) => WEEKDAYS[d]).join(" و")}`;
}

/** «9:00 ص إلى 12:00 م» */
export function periodLabel(period: Pick<OpeningPeriod, "from" | "to">): string {
  return `${clock12(period.from)} إلى ${clock12(period.to)}`;
}

/** «9:00 ص – 12:00 م» — لخانتي الدوام في «زرنا في المركز» */
export function periodRange(period: Pick<OpeningPeriod, "from" | "to">): string {
  return `${clock12(period.from)} – ${clock12(period.to)}`;
}

/** «كل الأيام عدا الجمعة، 9:00 ص إلى 12:00 م و4:00 م إلى 7:30 م» */
export function hoursSentence(site: { closed_weekdays: readonly number[]; opening_periods: readonly OpeningPeriod[] }): string {
  return `${openDaysLabel(site.closed_weekdays)}، ${site.opening_periods.map(periodLabel).join(" و")}`;
}
