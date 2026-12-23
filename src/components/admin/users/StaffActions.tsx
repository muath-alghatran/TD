"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog, type ConfirmDialogProps } from "@/components/admin/kit/ConfirmDialog";
import { useToast } from "@/components/admin/kit/Toast";
import { clearStaffMfaAction, resetStaffPasswordAction, setStaffActiveAction, setStaffMfaRequiredAction } from "@/lib/actions/admin/users";
import { revokeStaffSessions } from "@/lib/actions/auth";
import type { StaffRole } from "@/lib/domain/permissions";
import { TempPassword } from "./TempPassword";

type DialogKey = "reset" | "disable" | "enable" | "mfa-on" | "mfa-off" | "clear-mfa" | "revoke";

/**
 * إجراءات حساب الموظف (برومت v3.0 §5.9): كلمة مرور مؤقتة جديدة، تعطيل الحساب أو تفعيله، فرض تطبيق
 * التحقق ورفعه، حذف تطبيق التحقق (فقد جواله)، و«أخرجه من كل الأجهزة». كل إجراء بتأكيد يقول ما يحدث
 * بالضبط، ويُسجَّل باسم القائد. كلمة المرور الجديدة تظهر مرة واحدة هنا.
 */
export function StaffActions({
  staffId,
  username,
  displayName,
  role,
  active,
  mfaRequired,
  isSelf,
}: {
  staffId: string;
  username: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  mfaRequired: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<DialogKey | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const close = () => setDialog(null);

  function done(message: string) {
    toast.show({ message, tone: "success" });
    router.refresh();
  }

  const dialogs: Record<DialogKey, Omit<ConfirmDialogProps, "open" | "onClose">> = {
    reset: {
      title: `كلمة مرور جديدة لـ${displayName}`,
      details: ["تتولد كلمة مرور مؤقتة جديدة وتظهر لك مرة واحدة", "تبطل كلمة مروره الحالية", "يخرج من كل أجهزته", "يطلب منه أول دخول بالجديدة يغيّرها"],
      confirmLabel: "ولّد كلمة مرور جديدة",
      tone: "danger",
      acknowledge: "فهمت أنها تظهر مرة واحدة فقط",
      onConfirm: async () => {
        const res = await resetStaffPasswordAction({ staff_id: staffId });
        if (!res.ok) return res.error;
        setPassword(res.password);
        router.refresh();
        return null;
      },
    },
    disable: {
      title: `تعطيل ${displayName}`,
      details: ["ما يقدر يدخل اللوحة بعد الآن", "يخرج من كل أجهزته فوراً", "أفعاله السابقة تبقى في السجل", "تقدر ترجّع تفعيله بعدين"],
      confirmLabel: "عطّل الحساب",
      tone: "danger",
      typeToConfirm: username,
      onConfirm: async () => {
        const res = await setStaffActiveAction({ staff_id: staffId, active: false });
        if (!res.ok) return res.error;
        done(`تعطّل حساب ${displayName}`);
        return null;
      },
    },
    enable: {
      title: `تفعيل ${displayName}`,
      details: ["يقدر يدخل اللوحة من جديد بكلمة مروره الحالية", "صلاحياته تبقى كما كانت"],
      confirmLabel: "فعّل الحساب",
      onConfirm: async () => {
        const res = await setStaffActiveAction({ staff_id: staffId, active: true });
        if (!res.ok) return res.error;
        done(`تفعّل حساب ${displayName}`);
        return null;
      },
    },
    "mfa-on": {
      title: `فرض تطبيق التحقق على ${displayName}`,
      details: ["جلساته الحالية بلا تحقق تتوقف عن العمل", "يسجّل تطبيق التحقق في دخوله القادم ويدخل بالرمز بعدها"],
      confirmLabel: "افرض تطبيق التحقق",
      onConfirm: async () => {
        const res = await setStaffMfaRequiredAction({ staff_id: staffId, required: true });
        if (!res.ok) return res.error;
        done(`فُرض تطبيق التحقق على ${displayName}`);
        return null;
      },
    },
    "mfa-off": {
      title: `رفع فرض تطبيق التحقق عن ${displayName}`,
      details: ["يدخل بكلمة المرور وحدها", "تطبيق التحقق المسجّل عنده يبقى ولا يُحذف"],
      confirmLabel: "ارفع الفرض",
      tone: "danger",
      acknowledge: "فهمت أن الدخول يصير أضعف بدون التطبيق",
      onConfirm: async () => {
        const res = await setStaffMfaRequiredAction({ staff_id: staffId, required: false });
        if (!res.ok) return res.error;
        done(`رُفع فرض تطبيق التحقق عن ${displayName}`);
        return null;
      },
    },
    "clear-mfa": {
      title: `حذف تطبيق التحقق عند ${displayName}`,
      details: ["يُحذف التطبيق المسجّل عنده (مثلاً لو فقد جواله)", "يسجّل تطبيقاً جديداً في دخوله القادم إن كان مفروضاً عليه", "ما تتغير كلمة مروره"],
      confirmLabel: "احذف تطبيق التحقق",
      tone: "danger",
      typeToConfirm: username,
      onConfirm: async () => {
        const res = await clearStaffMfaAction({ staff_id: staffId });
        if (!res.ok) return res.error;
        done(`انحذف تطبيق التحقق عند ${displayName}`);
        return null;
      },
    },
    revoke: {
      title: `إخراج ${displayName} من كل الأجهزة`,
      details: ["كل جلساته الحالية تنتهي فوراً في كل جهاز", "يحتاج يدخل من جديد بكلمة المرور والتحقق", "الحساب يبقى فعّالاً وصلاحياته كما هي"],
      confirmLabel: "أخرجه من كل الأجهزة",
      tone: "danger",
      acknowledge: "فهمت أنه ينقطع عن شغله الحالي",
      onConfirm: async () => {
        const res = await revokeStaffSessions(staffId);
        if (!res.ok) return res.error;
        done(`خرج ${displayName} من كل الأجهزة`);
        return null;
      },
    },
  };

  const open = (key: DialogKey) => () => setDialog(key);
  const current = dialog ? dialogs[dialog] : null;

  return (
    <div className="adm-staff-actions">
      {password ? <TempPassword username={username} password={password} onDone={() => setPassword(null)} heading="كلمة المرور الجديدة" /> : null}
      <div className="adm-ppl-btns">
        <button type="button" className="btn btn-secondary" onClick={open("reset")}>
          كلمة مرور مؤقتة جديدة
        </button>
        <button type="button" className="btn btn-secondary" onClick={open("revoke")}>
          أخرجه من كل الأجهزة
        </button>
        {role !== "leader" ? (
          <button type="button" className="btn btn-secondary" onClick={open(mfaRequired ? "mfa-off" : "mfa-on")}>
            {mfaRequired ? "ارفع فرض تطبيق التحقق" : "افرض تطبيق التحقق"}
          </button>
        ) : null}
        <button type="button" className="btn btn-secondary" onClick={open("clear-mfa")}>
          احذف تطبيق التحقق (فقد جواله)
        </button>
        {isSelf ? null : (
          <button type="button" className={`btn ${active ? "btn-secondary" : "btn-primary"}`} onClick={open(active ? "disable" : "enable")}>
            {active ? "عطّل الحساب" : "فعّل الحساب"}
          </button>
        )}
      </div>
      {current ? <ConfirmDialog open onClose={close} {...current} /> : null}
    </div>
  );
}
