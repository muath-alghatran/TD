"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * نافذة أصلية (dialog + showModal): التركيز يبقى داخلها، وEscape يغلقها، والتركيز يرجع لمن فتحها.
 * أساس ConfirmDialog ولوحة البحث وورقة «المزيد». المحتوى يُرسم والنافذة مفتوحة فقط، فتبدأ حالته من
 * جديد مع كل فتح.
 *
 * - variant: center (تأكيد)، palette (البحث الشامل: أعلى الشاشة، وكاملة على الجوال)، sheet (ورقة من
 *   أسفل الجوال).
 * - dismissible: Escape والضغط خارجها يغلقانها (false أثناء تنفيذ إجراء).
 * - العنصر الذي عليه data-autofocus يأخذ التركيز عند الفتح (وإلا أول عنصر).
 */
export function Dialog({
  open,
  onClose,
  labelledBy,
  describedBy,
  variant = "center",
  dismissible = true,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  describedBy?: string;
  variant?: "center" | "palette" | "sheet";
  dismissible?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      el.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`adm-dlg is-${variant}${className ? ` ${className}` : ""}`}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClose={onClose}
      onCancel={(e) => {
        if (!dismissible) e.preventDefault();
      }}
      onClick={(e) => {
        // الضغط على الخلفية يصل للنافذة نفسها (المحتوى داخل .adm-dlg-in)
        if (dismissible && e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="adm-dlg-in">{open ? children : null}</div>
    </dialog>
  );
}
