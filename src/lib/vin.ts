/**
 * رقم الهيكل (VIN) كما يُعرض ويُفحص في كراجي والوثيقة: 17 خانة بلا I وO وQ.
 * لا نتحقق من خانة التحقق (الخانة 9): كثير من سيارات الخليج لا تلتزم بها.
 */

const VIN_LENGTH = 17;

/** عرض مجمّع للمراجعة: «XXX XXXXXX XXXXXXXX» (3 · 6 · 8) */
export function groupVin(vin: string): string {
  return [vin.slice(0, 3), vin.slice(3, 9), vin.slice(9, VIN_LENGTH)].filter(Boolean).join(" ");
}

export function isCompleteVin(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
}
