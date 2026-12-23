/** مرحلة واحدة على طريق الطلب في «طلباتي» و«تتبع الطلب» (RoadTrack) */

export type StageState = "done" | "current" | "next" | "failed";

export interface OrderStage {
  key: "requested" | "confirmed" | "paid" | "prep" | "handover" | "delivered";
  label: string;
  /** اسم قصير لمحطة الطريق */
  short: string;
  note: string;
  at: Date | null;
  /** التاريخ فقط بلا ساعة — حين لا تُسجَّل الساعة الفعلية */
  dateOnly?: boolean;
  state: StageState;
}
