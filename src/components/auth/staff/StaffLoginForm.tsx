"use client";

import { useActionState } from "react";
import { Icon } from "@/components/ui/Icon";
import { staffSignIn } from "@/lib/actions/auth";
import type { StaffFormState } from "@/lib/db/auth/types";
import { LoginMark } from "../LoginMark";

const INITIAL: StaffFormState = { error: null };

/**
 * دخول الموظفين باسم المستخدم وكلمة المرور (Server Action staffSignIn). النجاح يعيد التوجيه للخطوة
 * التالية: تطبيق التحقق، أو تغيير كلمة المرور، أو اللوحة. يعمل بلا JavaScript أيضاً (نموذج عادي).
 */
export function StaffLoginForm({ next, notice }: { next: string; notice: string | null }) {
  const [state, formAction, pending] = useActionState(staffSignIn, INITIAL);
  return (
    <form className="card login-card" action={formAction} aria-busy={pending || undefined}>
      <div className="login-head">
        <LoginMark icon="user" />
        <div className="login-head-text">
          <h1 className="login-title">دخول الموظفين</h1>
          <p className="login-sub">لوحة تحكم ترست درايف</p>
        </div>
      </div>

      {notice && !state.error && (
        <p className="hint" role="status">
          {notice}
        </p>
      )}

      <div className="login-fields">
        <div>
          <label className="label" htmlFor="staff-username">
            اسم المستخدم
          </label>
          <input
            id="staff-username"
            name="username"
            className="input ltr-input"
            dir="ltr"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={64}
            required
            aria-invalid={state.field === "username" || undefined}
          />
        </div>
        <div>
          <label className="label" htmlFor="staff-password">
            كلمة المرور
          </label>
          <input
            id="staff-password"
            name="password"
            type="password"
            className="input ltr-input"
            dir="ltr"
            autoComplete="current-password"
            maxLength={200}
            required
            aria-invalid={state.field === "password" || undefined}
          />
        </div>
      </div>
      <input type="hidden" name="next" value={next} />

      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-lg btn-block" aria-disabled={pending || undefined}>
        دخول اللوحة
        <Icon name="chevronLeft" size={18} strokeWidth={2} />
      </button>
    </form>
  );
}
