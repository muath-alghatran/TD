"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { Icon } from "@/components/ui/Icon";
import { useDemoUser } from "@/lib/demo/hooks";
import { DEMO_CODE, readUser } from "@/lib/demo/auth";
import type { DemoUser } from "@/lib/demo/types";
import { LoginPanel } from "./LoginPanel";

/**
 * بوابة الدخول للنماذج: «أرسل الطلب» بدون دخول يفتح الدخول في نافذة فوق النموذج نفسه، وبعد
 * التحقق يكمل الإرسال — فيرجع العميل لنفس الخطوة ببياناته كما هي. نافذة dialog أصلية:
 * التركيز يبقى داخلها، وEscape يغلقها. بنفس قالب صفحة الدخول: الشريط التجريبي ومؤشر الخطوتين.
 */
export function useLoginGate() {
  const user = useDemoUser();
  const [pending, setPending] = useState<((user: DemoUser) => void) | null>(null);
  // يُعاد تركيب لوحة الدخول مع كل فتح فتبدأ من خطوة الرقم
  const [round, setRound] = useState(0);

  const requireLogin = useCallback((then: (user: DemoUser) => void) => {
    const current = readUser();
    if (current) then(current);
    else {
      setRound((n) => n + 1);
      setPending(() => then);
    }
  }, []);

  const dialog = (
    <LoginDialog
      round={round}
      open={pending !== null}
      onClose={() => setPending(null)}
      onDone={(u) => {
        const then = pending;
        setPending(null);
        then?.(u);
      }}
    />
  );

  return { user, requireLogin, dialog };
}

export function LoginDialog({
  open,
  round = 0,
  onClose,
  onDone,
}: {
  open: boolean;
  round?: number;
  onClose: () => void;
  onDone: (user: DemoUser) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog ref={ref} className="login-dialog" aria-labelledby="login-dialog-title" onClose={onClose}>
      <div className="login-dialog-hd">
        <h2 id="login-dialog-title" className="login-dialog-title">
          سجّل دخولك عشان نرسل طلبك
        </h2>
        <button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}>
          <Icon name="x" size={18} />
        </button>
      </div>
      <DemoBanner bare code={DEMO_CODE} />
      {open && <LoginPanel key={round} heading="h3" onDone={onDone} intro="طلبك محفوظ كما هو، وبعد الدخول نرسله مباشرة." />}
    </dialog>
  );
}
