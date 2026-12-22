/**
 * مصادر البحث الشامل لقسم «اليوم»: الطلبات (رمز TD- أو رقم أو جوال أو اسم أو سيارة)، والعملاء، والشحنات
 * (رقم التتبع)، والقطع. كل مصدر Server Action يتحقق من الجلسة بنفسه (src/lib/actions/admin/search.ts).
 * يمرَّرها src/app/admin/(panel)/layout.tsx إلى AdminShell في searchSources.
 */
import { searchCustomersAction, searchOrdersAction, searchPartsAction, searchShipmentsAction } from "@/lib/actions/admin/search";
import type { AdminSearchSource } from "../shell/search";

export const ADMIN_SEARCH_SOURCES: readonly AdminSearchSource[] = [
  { id: "orders", label: "الطلبات", intents: ["order_code", "phone", "digits", "text"], search: searchOrdersAction },
  { id: "customers", label: "العملاء", intents: ["phone", "digits", "text"], search: searchCustomersAction },
  { id: "shipments", label: "الشحنات", minLength: 4, intents: ["code", "digits"], search: searchShipmentsAction },
  { id: "parts", label: "القطع", intents: ["text", "code"], search: searchPartsAction },
];
