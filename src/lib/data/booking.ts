import "server-only";
import { BOOKING_RULES, type BookingPeriodRow, type BookingRulesRow } from "@/data/booking";
import { readTable } from "@/lib/db/content";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { BookingPeriodRow, BookingRulesRow } from "@/data/booking";

/** قواعد الحجز: الأيام والفترات والمواعيد ونافذة الأشهر — من القاعدة، والبذرة إن لم يوجد الصف */
export const getBookingRules = defineReader("getBookingRules", [TAGS.services, TAGS.settings], async (): Promise<BookingRulesRow> => {
  const [[rules], periods] = await Promise.all([
    readTable("booking_rules", { columns: ["closed_weekdays", "week_starts_on", "window_months", "min_lead_days"], limit: 1 }),
    readTable("booking_periods", { columns: ["key", "name", "from", "to", "slots"], order: [{ column: "sort" }, { column: "key" }] }),
  ]);
  if (!rules) return structuredClone(BOOKING_RULES);
  return { ...rules, periods: periods as unknown as BookingPeriodRow[] } as BookingRulesRow;
});
