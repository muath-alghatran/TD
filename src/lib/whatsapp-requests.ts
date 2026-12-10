/**
 * رسائل واتساب للقطعة غير الموجودة والسيارة خارج القائمة ومتابعة الطلب — نفس نهج whatsapp-checkout.ts:
 * رابط wa.me مُعبّأ مسبقاً يراجعه العميل ويرسله بنفسه، ثم يؤكَّد الطلب بشرياً.
 */
import { orderCode, type LocalOrder } from "./orders";
import { buildWhatsAppLink, generationLine } from "./whatsapp-checkout";

export { buildWhatsAppLink };

/** السيارة كما تصل المركز في رسائل القطع */
export interface PartRequestVehicle {
  label: string;
  generationCode?: string;
  /** فارغ حين لم يُدخله العميل */
  vin: string;
}

function vehicleLines(vehicle: PartRequestVehicle): (string | null)[] {
  return [`السيارة: ${vehicle.label}`, generationLine(vehicle.generationCode), vehicle.vin ? `رقم الهيكل: ${vehicle.vin}` : null];
}

/** «ما لقيت قطعتي» — يصل المركز النص كما كتبه العميل */
export function buildPartNotFoundMessage(input: { vehicle: PartRequestVehicle | null; searchText: string }): string {
  return [
    "أبحث عن قطعة — Trust Drive",
    "",
    ...(input.vehicle ? vehicleLines(input.vehicle) : []),
    `القطعة كما أعرفها: «${input.searchText}»`,
    "",
    "ما لقيتها في الموقع — أرجو المساعدة في إيجادها.",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

/** سيارة ليست في قائمة الموقع — يكمل العميل طلبه على واتساب ويكتب القطعة بنفسه */
export function buildVehicleNotListedMessage(vehicleText: string): string {
  return [
    "طلب قطعة غيار — Trust Drive",
    "",
    `السيارة: ${vehicleText}`,
    "(سيارتي غير موجودة في قائمة الموقع)",
    "القطعة المطلوبة: ",
  ].join("\n");
}

export function buildOrderFollowUpMessage(order: LocalOrder): string {
  // طلب من قائمة الأسعار بلا رقم قطعة بعد — يحدده المركز عند التأكيد
  const part = order.partOem ? `${order.partName} (${order.partOem})` : order.partName;
  return [`استفسار عن طلب ${orderCode(order.id)} — Trust Drive`, `القطعة: ${part}`].join("\n");
}

export const HELLO_MESSAGE = "السلام عليكم، عندي استفسار — Trust Drive";
