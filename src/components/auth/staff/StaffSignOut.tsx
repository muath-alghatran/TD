import { staffSignOut } from "@/lib/actions/auth";

/** «خروج» من خطوات الدخول (تغيير كلمة المرور وتطبيق التحقق): نموذج عادي يعمل بلا JavaScript */
export function StaffSignOut({ label = "خروج" }: { label?: string }) {
  return (
    <form action={staffSignOut}>
      <button type="submit" className="login-link">
        {label}
      </button>
    </form>
  );
}
