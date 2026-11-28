import { BOOKING_RULES, type BookingRulesRow } from "@/data/booking";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { BookingPeriodRow, BookingRulesRow } from "@/data/booking";

/** قواعد الحجز: الأيام والفترات والمواعيد ونافذة الأشهر */
export const getBookingRules = defineReader("getBookingRules", TAGS.services, (): BookingRulesRow => BOOKING_RULES);
