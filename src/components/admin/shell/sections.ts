/**
 * أقسام لوحة التحكم (برومت v3.0 §5.1) بترتيب البرومت، ومن يراها، وأين تظهر. جدول بيانات صافٍ يقرؤه
 * الخادم (تصفية الصلاحيات في access.ts) والمتصفح (القسم النشط والشريط السفلي)، فلا استيراد فيه إلا
 * الأنواع.
 *
 * من يرى القسم (access):
 *   staff  كل موظف نشط (القائد والمشرف والمندوب)
 *   desk   القائد والمشرف (المندوب مهامه فقط، المرحلة ب)
 *   leader القائد وحده: الأسعار والمستخدمون والإعدادات لا تُمنح أبداً (القرار 3، §5.9)
 *   any    القائد، أو مشرف مُنح واحدة من الصلاحيات (من src/lib/domain/permissions.ts)
 *
 * path نسبي للوحة («/orders»)، والرابط الفعلي من adminHref/useAdminHref حسب السطح.
 */
import type { PermissionKey, StaffRole } from "@/lib/domain/permissions";
import type { AdminIconName } from "../kit/AdminIcon";

export type AdminSectionKey =
  | "today"
  | "orders"
  | "appointments"
  | "shipping"
  | "customers"
  | "prices"
  | "catalog"
  | "content"
  | "reports"
  | "users"
  | "settings"
  | "legacy";

export type SectionAccess =
  | { kind: "staff" }
  | { kind: "desk" }
  | { kind: "leader" }
  | { kind: "any"; permissions: readonly PermissionKey[] };

export interface AdminSection {
  key: AdminSectionKey;
  /** اسم القسم: في القائمة، وعنوان صفحته h1 */
  label: string;
  /** المسار داخل اللوحة: «/» لليوم، و«/orders» … */
  path: string;
  icon: AdminIconName;
  /** سطر يشرح القسم: تحت عنوان صفحته، وتحت اسمه في البحث الشامل */
  summary: string;
  /** كلمات إضافية يجده بها البحث الشامل */
  keywords: readonly string[];
  access: SectionAccess;
  /** في الشريط السفلي على الجوال (والباقي تحت «المزيد») */
  tab: boolean;
  /** رابط مؤقت تحت فاصل في آخر القائمة (اللوحة التجريبية السابقة حتى تُستبدل) */
  secondary?: boolean;
}

/** ما يلزم التنقل من جلسة الموظف: requireStaff().staff بشكل src/lib/db/session.ts */
export interface ShellStaff {
  id: string;
  username: string;
  display_name: string;
  role: StaffRole;
  permissions: readonly string[];
}

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    key: "today",
    label: "اليوم",
    path: "/",
    icon: "house",
    summary: "عدادات اليوم، وطابور وعد 12 ساعة، ومواعيد اليوم، والتنبيهات",
    keywords: ["الرئيسية", "عدادات", "وعد", "طابور", "تنبيهات"],
    access: { kind: "staff" },
    tab: true,
  },
  {
    key: "orders",
    label: "الطلبات",
    path: "/orders",
    icon: "clipboardList",
    summary: "كل الطلبات في قائمة واحدة: الحجز والقطع والمفاتيح والتصفية والسطحة",
    keywords: ["طلب", "اعتماد", "دفع", "تسليم", "إلغاء"],
    access: { kind: "desk" },
    tab: true,
  },
  {
    key: "appointments",
    label: "المواعيد",
    path: "/appointments",
    icon: "calendar",
    summary: "مواعيد المركز لكل مجموعة خدمة، والسعة والتأجيل",
    keywords: ["موعد", "حجز", "تقويم", "تأجيل"],
    access: { kind: "desk" },
    tab: true,
  },
  {
    key: "shipping",
    label: "الشحن",
    path: "/shipping",
    icon: "truck",
    summary: "الشحنات وأرقام التتبع، وما يحتاج مراجعة اليوم",
    keywords: ["شحنة", "تتبع", "ناقل", "توصيل", "كرتون"],
    access: { kind: "any", permissions: ["ship", "approve"] },
    tab: false,
  },
  {
    key: "customers",
    label: "العملاء",
    path: "/customers",
    icon: "users",
    summary: "ملف كل عميل: سياراته وعناوينه وطلباته وفواتيره وتقييماته",
    keywords: ["عميل", "جوال", "سيارة", "فاتورة", "حظر"],
    access: { kind: "desk" },
    tab: false,
  },
  {
    key: "prices",
    label: "الأسعار",
    path: "/prices",
    icon: "tag",
    summary: "أسعار القطع وشغل اليد والمفاتيح والتصفية والسطحة والشحن، وطلبات التسعير",
    keywords: ["سعر", "تسعير", "تكلفة", "ضمان", "excel", "إكسل"],
    access: { kind: "leader" },
    tab: false,
  },
  {
    key: "catalog",
    label: "الكتالوج",
    path: "/catalog",
    icon: "package",
    summary: "القطع والسيارات وأطقم المفاتيح وخدمات الحجز وعروض التصفية",
    keywords: ["قطعة", "قطع", "سيارات", "مفاتيح", "خدمات", "تصفية"],
    access: { kind: "any", permissions: ["edit_catalog"] },
    tab: false,
  },
  {
    key: "content",
    label: "المحتوى",
    path: "/content",
    icon: "fileText",
    summary: "الأسئلة الشائعة والسياسات وقوالب الرسائل ومكتبة الصور",
    keywords: ["سياسة", "أسئلة", "رسائل", "قوالب", "صور"],
    access: { kind: "any", permissions: ["edit_content"] },
    tab: false,
  },
  {
    key: "reports",
    label: "التقارير",
    path: "/reports",
    icon: "barChart",
    summary: "الطلبات والمبيعات والتحويل والالتزام بالوعد والشحن، وتصدير CSV",
    keywords: ["تقرير", "مبيعات", "csv", "تحويل"],
    access: { kind: "any", permissions: ["reports"] },
    tab: false,
  },
  {
    key: "users",
    label: "المستخدمون",
    path: "/users",
    icon: "userCog",
    summary: "المشرفون وصلاحياتهم، وسجل النشاط، والجلسات",
    keywords: ["مشرف", "صلاحيات", "نشاط", "جلسات", "كلمة المرور"],
    access: { kind: "leader" },
    tab: false,
  },
  {
    key: "settings",
    label: "الإعدادات",
    path: "/settings",
    icon: "cog",
    summary: "بيانات المركز والدوام والعطل والمهل والتوصيل والضريبة",
    keywords: ["دوام", "عطل", "ضريبة", "توصيل", "مهل", "عربون"],
    access: { kind: "leader" },
    tab: false,
  },
  {
    key: "legacy",
    label: "اللوحة التجريبية",
    path: "/legacy",
    icon: "layers",
    summary: "اللوحة السابقة على بيانات هذا الجهاز، حتى تكتمل الأقسام الجديدة",
    keywords: ["تجريبية", "سابقة", "قديمة"],
    access: { kind: "desk" },
    tab: false,
    secondary: true,
  },
];

const BY_KEY: ReadonlyMap<AdminSectionKey, AdminSection> = new Map(ADMIN_SECTIONS.map((s) => [s.key, s]));

export function sectionByKey(key: AdminSectionKey): AdminSection {
  const section = BY_KEY.get(key);
  if (!section) throw new Error(`قسم غير معروف: ${key}`);
  return section;
}

/** يحذف «/» الأخيرة ويضمن «/» في الأول: «orders/» ← «/orders» */
function cleanPath(path: string): string {
  const withSlash = path.startsWith("/") ? path : `/${path}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") || "/" : withSlash;
}

/**
 * القسم النشط من المسار داخل اللوحة (بعد stripAdminBase): «/» لليوم وحده، وغيره المسار نفسه أو ما
 * تحته («/orders/abc» ← الطلبات). «/legacy/orders» للوحة التجريبية لا للطلبات.
 */
export function activeSectionKey(path: string, sections: readonly Pick<AdminSection, "key" | "path">[]): AdminSectionKey | null {
  const current = cleanPath(path.split(/[?#]/)[0] || "/");
  let best: Pick<AdminSection, "key" | "path"> | null = null;
  for (const section of sections) {
    const target = cleanPath(section.path);
    const hit = target === "/" ? current === "/" : current === target || current.startsWith(`${target}/`);
    if (hit && (!best || target.length > cleanPath(best.path).length)) best = section;
  }
  return best ? best.key : null;
}

/** الشريط السفلي على الجوال: أقسام الشريط الظاهرة (حتى ثلاثة)، والباقي تحت «المزيد» */
export function splitTabs<T extends Pick<AdminSection, "tab">>(sections: readonly T[], max: number = 3): { tabs: T[]; more: T[] } {
  const tabs: T[] = [];
  const more: T[] = [];
  for (const section of sections) {
    if (section.tab && tabs.length < max) tabs.push(section);
    else more.push(section);
  }
  return { tabs, more };
}
