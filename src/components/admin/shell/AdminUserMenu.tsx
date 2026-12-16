"use client";

import Link from "next/link";
import { useTheme } from "@/lib/local-store";
import { applyTheme } from "@/lib/theme";
import { STAFF_ROLE_LABELS } from "@/lib/domain/permissions";
import { AdminIcon } from "../kit/AdminIcon";
import { Popover } from "../kit/Popover";
import { useAdminHref } from "./AdminHref";
import type { ShellStaff } from "./sections";

/** أول حرف من أول كلمتين: «معاذ» ← «م» */
function initials(name: string): string {
  const words = name.replace(/[()]/g, " ").trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("");
}

/**
 * قائمة المستخدم في طرف الشريط العلوي: الاسم والدور واسم المستخدم، و«تغيير كلمة المرور»، ومفتاح
 * الوضع الليلي، و«خروج». signOut دالة خادم ('use server') يمررها (panel)/layout.tsx، وبدونها «خروج»
 * رابط لصفحة الدخول.
 */
export function AdminUserMenu({
  staff,
  signOut,
}: {
  staff: Pick<ShellStaff, "display_name" | "username" | "role">;
  signOut?: (formData: FormData) => void | Promise<void>;
}) {
  const theme = useTheme();
  const href = useAdminHref();
  const role = STAFF_ROLE_LABELS[staff.role] ?? staff.role;
  const dark = theme === "dark";

  return (
    <Popover
      className="adm-user"
      summaryClassName="adm-user-btn"
      label={`حسابك: ${staff.display_name}، ${role}`}
      summary={
        <>
          <span className="adm-avatar" aria-hidden="true">
            {initials(staff.display_name)}
          </span>
          <span className="adm-user-name" aria-hidden="true">
            {staff.display_name}
          </span>
          <AdminIcon name="chevronDown" size={16} />
        </>
      }
    >
      {(close) => (
        <div className="adm-user-panel">
          <div className="adm-user-hd">
            <b>{staff.display_name}</b>
            <span className="adm-user-role">{role}</span>
            <span className="t-data adm-user-id" translate="no">
              {staff.username}
            </span>
          </div>
          <div className="adm-pop-sep" />
          <Link href={href("/password")} className="adm-pop-item" onClick={close}>
            <AdminIcon name="key" size={18} />
            تغيير كلمة المرور
          </Link>
          <button type="button" role="switch" aria-checked={dark} className="adm-pop-item" onClick={() => applyTheme(dark ? "light" : "dark")}>
            <AdminIcon name="moon" size={18} />
            الوضع الليلي
            <span className="adm-switch-ui" aria-hidden="true" />
          </button>
          <div className="adm-pop-sep" />
          {signOut ? (
            <form action={signOut}>
              <button type="submit" className="adm-pop-item">
                <AdminIcon name="logOut" size={18} />
                خروج
              </button>
            </form>
          ) : (
            <Link href={href("/login")} className="adm-pop-item" onClick={close}>
              <AdminIcon name="logOut" size={18} />
              خروج
            </Link>
          )}
        </div>
      )}
    </Popover>
  );
}
