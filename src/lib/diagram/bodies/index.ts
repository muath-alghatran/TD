/**
 * هياكل المخطط العشرة، هيكل لكل مفتاح في BODY_TYPES (src/data/vehicles.ts). كلها بنفس حقول
 * BodySpec ويرسمها مولّد واحد (../render.ts)، فالهيكل الجديد ملف مواصفات فقط بلا تعديل على دوال الرسم.
 */
import type { BodyType } from "@/data/vehicles";
import type { BodySpec } from "../model";
import { HATCHBACK } from "./hatchback";
import { PICKUP } from "./pickup";
import { PICKUP_LARGE } from "./pickup-large";
import { SEDAN_LARGE } from "./sedan-large";
import { SEDAN_MID } from "./sedan-mid";
import { SEDAN_SMALL } from "./sedan-small";
import { SUV_LARGE } from "./suv-large";
import { SUV_MID } from "./suv-mid";
import { SUV_SMALL } from "./suv-small";
import { VAN } from "./van";

export const DIAGRAM_BODIES: Readonly<Record<BodyType, BodySpec>> = {
  "sedan-small": SEDAN_SMALL,
  "sedan-mid": SEDAN_MID,
  "sedan-large": SEDAN_LARGE,
  hatchback: HATCHBACK,
  "suv-small": SUV_SMALL,
  "suv-mid": SUV_MID,
  "suv-large": SUV_LARGE,
  pickup: PICKUP,
  "pickup-large": PICKUP_LARGE,
  van: VAN,
};

/** مواصفات هيكل سيارة العميل */
export function diagramBody(body: BodyType): BodySpec {
  return DIAGRAM_BODIES[body];
}
