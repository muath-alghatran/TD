/**
 * الأدوار والصلاحيات (برومت v3.0: القرارات 3 و4 و13، والقسم 5.9، وخطة v3.0 القسمان 2.8 و2.9).
 * القائد كل الصلاحيات، والمشرف ما مُنح له من القابلة للمنح فقط، والمندوب مهامه فقط. الأسعار
 * والتكاليف والرسوم والمستخدمون والإعدادات للقائد وحده ولا تُمنح أبداً.
 * نفس قاعدة دالة القاعدة has_permission(): الحساب نشط، وجلسته بعد sessions_revoked_at، والقائد (ومن
 * فُرض عليه تطبيق التحقق) بمستوى aal2.
 */
import type { Instant } from "./types";
import { toMs } from "./working-hours";

/** القابلة للمنح بمصفوفة المشرف */
export const GRANTABLE_PERMISSIONS = [
  "approve",
  "confirm_payment",
  "cancel",
  "refund",
  "ship",
  "edit_content",
  "edit_catalog",
  "view_full_phone",
  "reports",
] as const;

/** للقائد وحده دائماً */
export const LEADER_ONLY_PERMISSIONS = ["prices", "costs", "fees", "users", "settings"] as const;

export type GrantablePermission = (typeof GRANTABLE_PERMISSIONS)[number];
export type LeaderOnlyPermission = (typeof LEADER_ONLY_PERMISSIONS)[number];
export type PermissionKey = GrantablePermission | LeaderOnlyPermission;

/** صف جدول permissions */
export interface PermissionRow {
  key: PermissionKey;
  label: string;
  grantable: boolean;
}

export const PERMISSIONS: readonly PermissionRow[] = [
  { key: "approve", label: "الاعتماد", grantable: true },
  { key: "confirm_payment", label: "تأكيد الدفع", grantable: true },
  { key: "cancel", label: "الإلغاء", grantable: true },
  { key: "refund", label: "الاسترداد", grantable: true },
  { key: "ship", label: "الشحن", grantable: true },
  { key: "edit_content", label: "تعديل المحتوى", grantable: true },
  { key: "edit_catalog", label: "تعديل الكتالوج (بلا أسعار)", grantable: true },
  { key: "view_full_phone", label: "رؤية الجوال كاملاً", grantable: true },
  { key: "reports", label: "التقارير", grantable: true },
  { key: "prices", label: "الأسعار", grantable: false },
  { key: "costs", label: "التكاليف", grantable: false },
  { key: "fees", label: "الرسوم", grantable: false },
  { key: "users", label: "المستخدمون", grantable: false },
  { key: "settings", label: "الإعدادات", grantable: false },
];

export type StaffRole = "leader" | "supervisor" | "agent";

export const STAFF_ROLE_LABELS: Readonly<Record<StaffRole, string>> = {
  leader: "القائد",
  supervisor: "المشرف",
  agent: "المندوب",
};

/** ما يلزم من صف staff وصلاحياته الممنوحة (staff_permissions) */
export interface StaffPrincipal {
  role: StaffRole;
  active: boolean;
  /** المفاتيح الممنوحة للمشرف. غير القابل للمنح يُهمل */
  permissions?: readonly string[] | null;
  mfa_required?: boolean | null;
  sessions_revoked_at?: Instant | null;
}

/** ما يلزم من جلسة الدخول (JWT): مستوى التحقق ووقت الإصدار iat */
export interface StaffSession {
  aal?: "aal1" | "aal2" | string | null;
  issued_at?: Instant | null;
}

const GRANTABLE_SET: ReadonlySet<string> = new Set(GRANTABLE_PERMISSIONS);
const ALL_KEYS: readonly PermissionKey[] = [...GRANTABLE_PERMISSIONS, ...LEADER_ONLY_PERMISSIONS];

export function isGrantable(key: string): key is GrantablePermission {
  return GRANTABLE_SET.has(key);
}

export function isPermissionKey(key: string): key is PermissionKey {
  return (ALL_KEYS as readonly string[]).includes(key);
}

/** ما يُقبل في staff_permissions: القابل للمنح فقط، بلا تكرار، بترتيب المصفوفة */
export function sanitizeGrants(keys: Iterable<string>): GrantablePermission[] {
  const wanted = new Set(keys);
  return GRANTABLE_PERMISSIONS.filter((k) => wanted.has(k));
}

/**
 * الحساب نشط والجلسة صالحة: أُصدرت بعد «أخرجه من كل الأجهزة»، والقائد ومن فُرض عليه تطبيق التحقق
 * بمستوى aal2. بلا جلسة يُفحص التفعيل فقط (لإظهار الأزرار)، والخادم يمرر الجلسة دائماً.
 */
export function isSessionValid(staff: StaffPrincipal | null | undefined, session?: StaffSession | null): boolean {
  if (!staff || !staff.active) return false;
  if (session == null) return true;
  if (staff.sessions_revoked_at != null) {
    // مطابق لـ SQL (jwt_issued_at() > sessions_revoked_at): الجلسة الصادرة في لحظة الإخراج نفسها مرفوضة
    if (session.issued_at == null || toMs(session.issued_at) <= toMs(staff.sessions_revoked_at)) return false;
  }
  if ((staff.role === "leader" || staff.mfa_required) && session.aal !== "aal2") return false;
  return true;
}

export function isLeader(staff: StaffPrincipal | null | undefined, session?: StaffSession | null): boolean {
  return !!staff && staff.role === "leader" && isSessionValid(staff, session);
}

/** هل للموظف هذه الصلاحية؟ القائد كلها، والمشرف الممنوح من القابلة للمنح، والمندوب لا شيء منها */
export function hasPermission(staff: StaffPrincipal | null | undefined, key: string, session?: StaffSession | null): boolean {
  if (!staff || !isPermissionKey(key) || !isSessionValid(staff, session)) return false;
  if (staff.role === "leader") return true;
  if (staff.role !== "supervisor" || !isGrantable(key)) return false;
  return (staff.permissions ?? []).includes(key);
}

/** كل صلاحيات الموظف الفعلية */
export function permissionsOf(staff: StaffPrincipal | null | undefined, session?: StaffSession | null): PermissionKey[] {
  return ALL_KEYS.filter((k) => hasPermission(staff, k, session));
}
