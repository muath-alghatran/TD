"use client";

import { useActionState } from "react";
import { Icon } from "@/components/ui/Icon";
import { changeStaffPassword } from "@/lib/actions/auth";
import type { StaffFormState } from "@/lib/db/auth/types";
import { LoginMark } from "../LoginMark";

const INITIAL: StaffFormState = { error: null };

/** أول دخول (أو بعد إعادة التعيين من القائد): كلمة مرور جديدة تخص الموظف وحده */
export function StaffPasswordForm({ next, displayName }: { next: string; displayName: string }) {
  const [state, formAction, pending] = useActionState(changeStaffPassword, INITIAL);
  return (
    <form className="card login-card" action={formAction} aria-busy={pending || undefined}>
      <div className="login-head">
        <LoginMark icon="key" />
        <div className="login-head-text">
          <h1 className="login-title">اختر كلمة مرور جديدة</h1>
          <p className="login-sub">أهلاً {displayName}. كلمة المرور المؤقتة تنتهي هنا، واختر كلمة تعرفها أنت وحدك.</p>
        </div>
      </div>

      <div className="login-fields">
        <div>
          <label className="label" htmlFor="staff-new-password">
            كلمة المرور الجديدة
          </label>
          <input
            id="staff-new-password"
            name="password"
            type="password"
            className="input ltr-input"
            dir="ltr"
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            required
            aria-describedby="staff-new-password-hint"
            aria-invalid={state.field === "password" || undefined}
          />
          <p id="staff-new-password-hint" className="hint">
            10 أحرف على الأقل، وفيها حروف وأرقام.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="staff-confirm-password">
            أكّد كلمة المرور
          </label>
          <input
            id="staff-confirm-password"
            name="confirm"
            type="password"
            className="input ltr-input"
            dir="ltr"
            autoComplete="new-password"
            maxLength={128}
            required
            aria-invalid={state.field === "confirm" || undefined}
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
        احفظ كلمة المرور وكمّل
        <Icon name="chevronLeft" size={18} strokeWidth={2} />
      </button>
    </form>
  );
}
