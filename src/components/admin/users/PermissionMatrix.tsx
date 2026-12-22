"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LockedValue } from "@/components/admin/kit/LockedValue";
import { useToast } from "@/components/admin/kit/Toast";
import { saveStaffPermissionsAction } from "@/lib/actions/admin/users";
import { LEADER_ONLY_PERMISSIONS, PERMISSIONS, sanitizeGrants, type GrantablePermission, type StaffRole } from "@/lib/domain/permissions";

const GRANTABLE = PERMISSIONS.filter((p) => p.grantable);
const LOCKED = PERMISSIONS.filter((p) => (LEADER_ONLY_PERMISSIONS as readonly string[]).includes(p.key));

/**
 * مصفوفة صلاحيات موظف (برومت v3.0 §5.9، ومعيار «الصلاحيات»): القابلة للمنح خانات تُحفظ بزر واحد، وغير
 * القابلة (الأسعار والتكاليف والرسوم والمستخدمون والإعدادات) ظاهرة مقفلة «للقائد وحده» ولا يمكن تفعيلها.
 * الحفظ كله أو لا شيء بدالة القاعدة، وتغييره يُسجَّل بقبل وبعد، ويسري على الموظف فوراً.
 */
export function PermissionMatrix({ staffId, role, initial, disabled }: { staffId: string; role: StaffRole; initial: readonly GrantablePermission[]; disabled?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [saved, setSaved] = useState<readonly GrantablePermission[]>(initial);
  const [granted, setGranted] = useState<ReadonlySet<GrantablePermission>>(new Set(initial));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const editable = role === "supervisor" && !disabled;
  const dirty = sanitizeGrants(granted).join() !== sanitizeGrants(saved).join();

  function toggle(key: GrantablePermission) {
    setGranted((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function save() {
    if (!dirty || pending) return;
    setError(null);
    start(async () => {
      const res = await saveStaffPermissionsAction({ staff_id: staffId, permissions: [...granted] });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const next = sanitizeGrants(res.permissions);
      setSaved(next);
      setGranted(new Set(next));
      toast.show({ message: "انحفظت الصلاحيات وسرت فوراً", tone: "success" });
      router.refresh();
    });
  }

  return (
    <div className="adm-perm">
      {role === "leader" ? <p className="adm-ppl-sub">القائد عنده كل الصلاحيات دائماً، ولا تُعدَّل.</p> : null}
      {role === "agent" ? <p className="adm-ppl-sub">المندوب يشوف مهامه فقط، والصلاحيات للمشرفين.</p> : null}
      <fieldset className="adm-perm-fieldset" disabled={!editable}>
        <legend>الصلاحيات الممنوحة</legend>
        <div className="adm-perm-grid">
          {GRANTABLE.map((p) => {
            const key = p.key as GrantablePermission;
            const on = role === "leader" ? true : granted.has(key);
            return (
              <label key={p.key} className="adm-check">
                <input type="checkbox" checked={on} onChange={() => toggle(key)} disabled={!editable} />
                <span>{p.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <ul className="adm-perm-locked" aria-label="صلاحيات للقائد وحده">
        {LOCKED.map((p) => (
          <li key={p.key}>
            <LockedValue reason="للقائد وحده">{p.label}</LockedValue>
            <span className="adm-ppl-sub">للقائد وحده</span>
          </li>
        ))}
      </ul>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {editable ? (
        <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty || pending} aria-busy={pending || undefined}>
          {pending ? "جارٍ الحفظ…" : "احفظ الصلاحيات"}
        </button>
      ) : null}
    </div>
  );
}
