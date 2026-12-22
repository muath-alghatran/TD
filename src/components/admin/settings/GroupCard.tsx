"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { saveSettingsAction } from "@/lib/actions/admin/settings";
import { SETTINGS_SCHEMAS, settingsIssues, SETTINGS_MESSAGES, type SettingsGroup } from "@/lib/validation/admin/settings";
import { ConfirmDialog } from "../kit/ConfirmDialog";
import { DetailSection } from "../kit/DetailLayout";
import { useToast } from "../kit/Toast";
import { formatDayTime } from "../kit/time";

export type FieldErrors = Record<string, string>;

/** ما يبنيه النموذج من حقوله: القيم، أو أخطاء حقول قبل أن تصل للمخطط */
export type BuildResult = { values: unknown } | { errors: FieldErrors };

/**
 * بطاقة مجموعة إعدادات: عنوان ووصف، وحقولها، وزر حفظ يقول ما يحفظ. الحفظ يمر بالخطوات: بناء القيم من
 * الحقول، ثم تحقق المخطط نفسه الذي في الخادم (خطأ تحت الحقل)، ثم نافذة تأكيد تقول بالضبط وش يتغير وعلى
 * أي شيء يسري، ثم Server Action، ثم إشعار وتحديث الصفحة. الخطأ القادم من الخادم يظهر في النافذة وتحت
 * الحقل إن عُرف مساره.
 */
export function GroupCard({
  group,
  title,
  description,
  updatedAt,
  saveLabel,
  confirmTitle,
  confirmDetails,
  tone = "default",
  build,
  onErrors,
  children,
}: {
  group: SettingsGroup;
  title: string;
  description?: ReactNode;
  /** آخر تعديل للمجموعة (ISO)، أو null للقيمة الأولى */
  updatedAt: string | null;
  saveLabel: string;
  confirmTitle: string;
  /** وش يصير بالضبط عند الحفظ، سطر لكل أثر */
  confirmDetails: () => readonly ReactNode[];
  tone?: "default" | "danger";
  build: () => BuildResult;
  onErrors: (errors: FieldErrors) => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const formId = useId();
  const [pending, setPending] = useState<unknown | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  function review(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const built = build();
    if ("errors" in built) {
      onErrors(built.errors);
      setFormError("في حقول تحتاج تصحيح، راجعها تحت كل حقل");
      return;
    }
    const parsed = SETTINGS_SCHEMAS[group].safeParse(built.values);
    if (!parsed.success) {
      const issues = settingsIssues(parsed.error);
      onErrors(Object.fromEntries(issues.map((i) => [i.path, i.message])));
      setFormError(issues[0]?.message ?? SETTINGS_MESSAGES.invalid);
      return;
    }
    onErrors({});
    setPending(built.values);
  }

  async function save(): Promise<string | null> {
    const result = await saveSettingsAction({ group, values: pending });
    if (!result.ok) {
      if (result.path) onErrors({ [result.path]: result.error });
      return result.error;
    }
    toast.show({ message: `انحفظ: ${title}. الموقع يتحدث خلال ثوانٍ`, tone: "success" });
    setPending(null);
    router.refresh();
    return null;
  }

  return (
    <DetailSection title={title} id={`set-${group}`}>
      {description ? <p className="adm-set-desc">{description}</p> : null}
      <form id={formId} className="adm-set-form" onSubmit={review} noValidate aria-label={title}>
        {children}
        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <div className="adm-set-actions">
          <button type="submit" className="btn btn-primary btn-sm">
            {saveLabel}
          </button>
          <span className="adm-set-stamp">{updatedAt ? `آخر تعديل ${formatDayTime(updatedAt)}` : "على القيمة الأولى"}</span>
        </div>
      </form>
      {pending !== null ? (
        <ConfirmDialog
          open
          onClose={() => setPending(null)}
          title={confirmTitle}
          details={[...confirmDetails()]}
          confirmLabel={saveLabel}
          tone={tone}
          onConfirm={save}
        />
      ) : null}
    </DetailSection>
  );
}
