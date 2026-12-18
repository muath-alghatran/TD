/**
 * شكل جلسة التطبيق وبناؤها من الصفوف — دالة صافية بلا قاعدة ولا next (src/lib/db/session.ts يقرأ
 * الصفوف ويمررها هنا، والاختبارات تبنيها مباشرة).
 */
import type { PermissionKey } from "@/lib/domain/permissions";
import type { Aal, Actor } from "../exec/types";
import type { CustomersRow, StaffRole, StaffRow } from "../types";
import { effectivePermissions, mfaRequired, staffGate, type AuthenticatedActor, type SessionTimes, type StaffGate } from "./access";

/** الموظف في الجلسة: حقول العرض، وما ينقصه، وصلاحياته الفعلية */
export interface StaffSession {
  id: string;
  username: string;
  display_name: string;
  role: StaffRole;
  /** تطبيق التحقق إلزامي له (القائد دائماً) */
  mfa_required: boolean;
  must_change_password: boolean;
  /** «ok» أو ما ينقص: تطبيق التحقق، أو تغيير كلمة المرور */
  gate: Exclude<StaffGate, "inactive" | "revoked">;
  permissions: PermissionKey[];
  last_login_at: string | null;
}

export type AppSession =
  | { kind: "anon"; actor: Actor; aal: null; customer?: undefined; staff?: undefined; ended: "inactive" | "revoked" | null }
  | { kind: "customer"; actor: AuthenticatedActor; aal: Aal; customer: CustomersRow; staff?: undefined }
  | { kind: "staff"; actor: AuthenticatedActor; aal: Aal; staff: StaffSession; customer?: undefined };

export type CustomerSession = Extract<AppSession, { kind: "customer" }>;
export type StaffAppSession = Extract<AppSession, { kind: "staff" }>;

export function anonSession(actor: Actor = { role: "anon" }, ended: "inactive" | "revoked" | null = null): AppSession {
  return { kind: "anon", actor, aal: null, ended };
}

export interface SessionRows {
  staff: StaffRow | null;
  /** صلاحيات المشرف الممنوحة (staff_permissions) */
  granted: readonly string[];
  customer: CustomersRow | null;
}

/** الجلسة من Actor والصفوف: موظف (بحالته وصلاحياته)، أو عميل، أو زائر */
export function buildSession(actor: Actor, times: SessionTimes | null, rows: SessionRows): AppSession {
  if (actor.role !== "authenticated" || !times) return anonSession(actor);
  const staff = rows.staff;
  if (staff) {
    const gate = staffGate(staff, times);
    if (gate === "inactive" || gate === "revoked") return anonSession(actor, gate);
    return {
      kind: "staff",
      actor,
      aal: times.aal,
      staff: {
        id: staff.id,
        username: staff.username,
        display_name: staff.display_name,
        role: staff.role,
        mfa_required: mfaRequired(staff),
        must_change_password: staff.must_change_password,
        gate,
        permissions: effectivePermissions(staff, rows.granted, times),
        last_login_at: staff.last_login_at,
      },
    };
  }
  if (rows.customer) return { kind: "customer", actor, aal: times.aal, customer: rows.customer };
  return anonSession(actor);
}

/** هل للجلسة هذه الصلاحية (لإظهار الأزرار والأقسام؛ الخادم والقاعدة يفحصان من جديد) */
export function can(session: AppSession, permission: PermissionKey): boolean {
  return session.kind === "staff" && session.staff.gate === "ok" && session.staff.permissions.includes(permission);
}
