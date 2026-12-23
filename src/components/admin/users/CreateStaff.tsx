"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";
import { Dialog } from "@/components/admin/kit/Dialog";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { createStaffAction } from "@/lib/actions/admin/users";
import { PERMISSIONS, type GrantablePermission } from "@/lib/domain/permissions";
import { TempPassword } from "./TempPassword";

const GRANTABLE = PERMISSIONS.filter((p) => p.grantable);

/**
 * إنشاء مشرف (برومت v3.0 §5.9): اسم مستخدم واسم ودور وصلاحياته، وكلمة مرور مؤقتة تتولد في الخادم وتظهر
 * مرة واحدة. تطبيق التحقق يُفرض عليه من هنا أو من صفحته. القائد وحده يصل لهذي الشاشة.
 */
export function CreateStaff() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"supervisor" | "agent">("supervisor");
  const [mfa, setMfa] = useState(false);
  const [granted, setGranted] = useState<ReadonlySet<GrantablePermission>>(new Set());
  const [error, setError] = useState<{ message: string; field: string | null } | null>(null);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const [pending, start] = useTransition();
  const titleId = "adm-create-staff-title";

  function reset() {
    setUsername("");
    setDisplayName("");
    setRole("supervisor");
    setMfa(false);
    setGranted(new Set());
    setError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    start(async () => {
      const res = await createStaffAction({ username, display_name: displayName, role, mfa_required: mfa, permissions: [...granted] });
      if (!res.ok) {
        setError({ message: res.error, field: res.field ?? null });
        return;
      }
      setCreated({ username: res.username, password: res.password });
      reset();
      setOpen(false);
      toast.show({ message: `انضاف ${res.username}`, tone: "success" });
      router.refresh();
    });
  }

  function toggle(key: GrantablePermission) {
    setGranted((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        <AdminIcon name="userCog" size={18} />
        أضف مشرفاً
      </button>
      {created ? <TempPassword username={created.username} password={created.password} onDone={() => setCreated(null)} /> : null}
      <Dialog open={open} onClose={() => (pending ? undefined : setOpen(false))} labelledBy={titleId} dismissible={!pending}>
        <form className="adm-create-staff" onSubmit={submit} noValidate>
          <h2 id={titleId} className="adm-confirm-title">
            أضف مشرفاً
          </h2>
          <Field label="اسم المستخدم" hint="حروف إنجليزية صغيرة وأرقام، يدخل به من صفحة دخول اللوحة" error={error?.field === "username" ? error.message : null} required>
            {(p) => <input {...p} name="username" className="input" dir="ltr" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} data-autofocus />}
          </Field>
          <Field label="الاسم" error={error?.field === "display_name" ? error.message : null} required>
            {(p) => <input {...p} name="display_name" className="input" maxLength={60} autoComplete="off" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />}
          </Field>
          <Field label="الدور" error={error?.field === "role" ? error.message : null}>
            {(p) => (
              <select {...p} name="role" className="select" value={role} onChange={(e) => setRole(e.target.value as "supervisor" | "agent")}>
                <option value="supervisor">مشرف</option>
                <option value="agent">مندوب</option>
              </select>
            )}
          </Field>
          <label className="adm-check">
            <input type="checkbox" name="mfa_required" checked={mfa} onChange={(e) => setMfa(e.target.checked)} />
            <span>أفرض عليه تطبيق التحقق (يسجّله في أول دخول)</span>
          </label>
          {role === "supervisor" ? (
            <fieldset className="adm-perm-fieldset">
              <legend>صلاحياته</legend>
              <div className="adm-perm-grid">
                {GRANTABLE.map((p) => (
                  <label key={p.key} className="adm-check">
                    <input type="checkbox" name="permissions" value={p.key} checked={granted.has(p.key as GrantablePermission)} onChange={() => toggle(p.key as GrantablePermission)} />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
              <p className="adm-ppl-sub">الأسعار والتكاليف والرسوم والمستخدمون والإعدادات للقائد وحده، ولا تُمنح.</p>
            </fieldset>
          ) : (
            <p className="adm-ppl-sub">المندوب يشوف مهامه فقط، بلا صلاحيات إضافية.</p>
          )}
          {error && !error.field ? (
            <p className="form-error" role="alert">
              {error.message}
            </p>
          ) : null}
          <div className="adm-confirm-actions">
            <button type="submit" className="btn btn-primary" disabled={pending || username.trim().length < 3 || displayName.trim().length < 1} aria-busy={pending || undefined}>
              {pending ? "جارٍ الإنشاء…" : "أنشئ الحساب وولّد كلمة المرور"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={pending}>
              رجوع
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

