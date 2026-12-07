/**
 * جدول vehicle_images — صور الأجيال الحقيقية (برومت v2.0، القسم 4). كلها فارغة الآن وتُرفع من
 * لوحة التحكم. حين توجد صورة لجيل يظهر فوق مخطط السيارة تبديل «صورة / مخطط»، وبدونها لا يظهر.
 * لا صور من الإنترنت ولا صورة مركّبة تُقدَّم كأنها حقيقية.
 */

export interface VehicleImageRow {
  /** من src/data/vehicle-generations.ts */
  generation_id: string;
  image_url: string;
  alt: string;
}

export const VEHICLE_IMAGES: readonly VehicleImageRow[] = [];
