/**
 * تبويبات قسم الأسعار (برومت v3.0 §5.4) بترتيب جدول البرومت، ثم التكلفة والهامش والضمان. جدول صافٍ يقرؤه
 * شريط التبويبات (PricesTabs) ويُختبر. «الشحن» وExcel صفحتان لوكيل آخر تحت القسم نفسه، وتبويباهما رابطان لهما.
 */
export type PricesTabKey = "parts" | "labor" | "keys" | "tow" | "fees" | "requests" | "excel" | "costs" | "warranty";

export interface PricesTab {
  key: PricesTabKey;
  label: string;
  /** المسار داخل اللوحة */
  path: string;
}

export const PRICES_TABS: readonly PricesTab[] = [
  { key: "parts", label: "القطع", path: "/prices" },
  { key: "labor", label: "شغل اليد", path: "/prices/labor" },
  { key: "keys", label: "المفاتيح والتصفية", path: "/prices/keys" },
  { key: "tow", label: "السطحة", path: "/prices/tow" },
  { key: "fees", label: "الشحن", path: "/prices/fees" },
  { key: "requests", label: "طلبات التسعير", path: "/prices/requests" },
  { key: "excel", label: "Excel", path: "/prices/excel" },
  { key: "costs", label: "التكلفة والهامش", path: "/prices/costs" },
  { key: "warranty", label: "الضمان", path: "/prices/warranty" },
];

/**
 * التبويب الحالي من المسار داخل اللوحة (بعد stripAdminBase): «/prices» و«/prices/parts/<قطعة>» للقطع،
 * وغيرها بأول جزء بعد «/prices». ما لا يُعرف يرجع للقطع.
 */
export function activePricesTab(path: string): PricesTabKey {
  const [section, sub] = (path.split(/[?#]/)[0] || "/").split("/").filter(Boolean);
  if (section !== "prices") return "parts";
  const hit = PRICES_TABS.find((tab) => tab.key !== "parts" && tab.path === `/prices/${sub ?? ""}`);
  return hit ? hit.key : "parts";
}
