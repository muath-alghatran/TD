import { useId, type ReactNode } from "react";

/** ما يُمرَّر للحقل نفسه ليرتبط باسمه وتلميحه وخطئه */
export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  required?: boolean;
}

/**
 * حقل نموذج: اسم مرتبط، وتلميح، وخطأ بجانب الحقل نفسه (لا في الأعلى). الحقل بأصناف النظام (.input
 * و.textarea وselect)، ويأخذ معرّفه وارتباطاته من الدالة:
 *
 *   <Field label="سبب الإلغاء" hint="يصل العميل في رسالة الإلغاء" error={errors.reason}>
 *     {(p) => <textarea {...p} name="reason" className="textarea" />}
 *   </Field>
 *
 * أو بمعرّف ثابت: <Field id="ref" label="رقم المرجع"><input id="ref" className="input" /></Field>.
 * optional يكتب «(اختياري)» بجانب الاسم، والإلزامي يأخذ required. أول حقل خاطئ يأخذ التركيز عند
 * الإرسال (منطق الصفحة).
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  optional = false,
  id,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode | null;
  required?: boolean;
  optional?: boolean;
  id?: string;
  className?: string;
  children: ReactNode | ((control: FieldControlProps) => ReactNode);
}) {
  const auto = useId();
  const fieldId = id ?? `fld${auto.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const control: FieldControlProps = {
    id: fieldId,
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    ...(error ? { "aria-invalid": true as const } : {}),
    ...(required ? { required: true } : {}),
  };
  return (
    <div className={`adm-field${error ? " has-error" : ""}${className ? ` ${className}` : ""}`}>
      <label className="label" htmlFor={fieldId}>
        {label}
        {optional ? <span className="adm-opt"> (اختياري)</span> : null}
      </label>
      {typeof children === "function" ? children(control) : children}
      {hint ? (
        <p id={hintId} className="hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="form-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** صف حقول: عمود واحد على الجوال، وعمودان أو ثلاثة أو أربعة من الآيباد */
export function FormRow({ cols = 2, children }: { cols?: 2 | 3 | 4; children: ReactNode }) {
  return (
    <div className="adm-formrow" data-cols={cols}>
      {children}
    </div>
  );
}
