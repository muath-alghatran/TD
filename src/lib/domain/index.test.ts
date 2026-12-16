import { describe, expect, it } from "vitest";
import * as domain from "./index";

describe("المدخل الموحد src/lib/domain", () => {
  it("يصدّر دوال الخطة القسم 4 كلها", () => {
    const required = [
      // pricing.ts
      "resolvePrice",
      "resolveWarranty",
      "lineTotal",
      "cartSubtotal",
      "vatFromInclusive",
      // shipping.ts
      "chargeableWeight",
      "cartCartons",
      "planParcels",
      "shippingQuote",
      // working-hours.ts
      "isOpen",
      "nextOpening",
      "addWorkingTime",
      "dueAt",
      "addWorkingDays",
      "promiseDate",
      "cutoffTime",
      "pauseAdjusted",
      // vat.ts
      "effectiveVatMode",
      "invoiceType",
      "zatcaQrTlv",
      // transitions.ts
      "TRANSITIONS",
      "canTransition",
      "SHIPMENT_TRANSITIONS",
      "applyShipmentEvent",
      // permissions.ts
      "PERMISSIONS",
      "GRANTABLE_PERMISSIONS",
      "hasPermission",
      // codes.ts
      "formatRequestCode",
      "formatDocumentNumber",
      "randomToken",
      // address.ts
      "normalizeShortAddress",
      "isShortAddress",
      "maskPhone",
      // deadlines.ts
      "promiseRisk",
      "replyClock",
    ];
    for (const name of required) expect(domain, name).toHaveProperty(name);
  });

  it("الضريبة من داخل السعر نفس الدالة من الملفين", () => {
    expect(domain.vatFromInclusive(11500)).toBe(1500);
  });
});
