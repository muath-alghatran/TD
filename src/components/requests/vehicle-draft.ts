import { getGaragedVehicles } from "@/lib/garage";
import type { RequestDraft } from "@/lib/validation/requests";
import type { ChosenVehicle } from "@/lib/vehicle-choice";

/**
 * سيارة الطلب كما تُرسل للخادم، ومعها سجلها في كراجي الجهاز إن كانت منه: الخادم يرفعه لحساب العميل
 * بنفس المعرّف (إدراج فقط)، فيبقى الطلب مربوطاً بسيارته في «كراجي».
 */
export function requestVehicleDraft(vehicle: ChosenVehicle): Pick<RequestDraft, "vehicle" | "garage"> {
  const record = vehicle.vehicle_id ? getGaragedVehicles().find((v) => v.id === vehicle.vehicle_id) : undefined;
  return {
    vehicle: {
      vehicle_id: vehicle.vehicle_id,
      vehicle_slug: vehicle.vehicle_slug,
      generation_id: vehicle.generation_id,
      label: vehicle.vehicle_label,
    },
    garage: record ? [record] : [],
  };
}
