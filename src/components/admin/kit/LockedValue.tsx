import type { ReactNode } from "react";
import { AdminIcon } from "./AdminIcon";

/**
 * قيمة ثابتة عند المشرف (القرار 4، و§5.1: أيقونة قفل بجانب كل سعر ثابت): القيمة وبجانبها قفل اسمه
 * لقارئ الشاشة «ثابت من القائد»، وتلميح يقول إن التعديل طلب للقائد. للعرض فقط، بلا تفاعل. في شاشات
 * القائد نفسه يُعرض الحقل القابل للتعديل لا هذا.
 *
 *   <LockedValue>{formatSar(item.price)} ر.س</LockedValue>
 */
export function LockedValue({ children, reason = "ثابت من القائد", className }: { children: ReactNode; reason?: string; className?: string }) {
  return (
    <span className={`adm-lock${className ? ` ${className}` : ""}`} title={`${reason}، وأي تعديل أو خصم يصير طلباً له`}>
      <span className="adm-lock-v">{children}</span>
      <AdminIcon name="lock" size={14} strokeWidth={1.75} label={reason} className="adm-lock-ic" />
    </span>
  );
}
