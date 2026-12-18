"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { Icon } from "@/components/ui/Icon";
import type { ClientCustomer } from "@/lib/db/auth/types";
import { LoginPanel } from "./LoginPanel";
import { refreshCustomer, setCustomer, useCustomer } from "./session-client";

/**
 * بوابة الدخول للنماذج: «أرسل الطلب» يسأل الخادم عن الجلسة (Server Action)، فالداخل يكمل الإرسال
 * مباشرة، وغير الداخل تفتح له نافذة الدخول فوق النموذج نفسه وبعد التحقق يكمل الإرسال — فيرجع العميل
 * لنفس الخطوة ببياناته كما هي. نافذة dialog أصلية: التركيز يبقى داخلها، وEscape يغلقها. بنفس قالب صفحة
 * الدخول: شريط البيئة ومؤشر الخطوتين.
 *
 * then يستلم العميل الداخل ({ id, name, phone })، والضغطة الثانية أثناء سؤال الخادم لا تُحسب.
 */
export function useLoginGate() {
  const user = useCustomer();
  const [pending, setPending] = useState<((user: ClientCustomer) => void) | null>(null);
  // يُعاد تركيب لوحة الدخول مع كل فتح فتبدأ من خطوة الرقم
  const [round, setRound] = useState(0);
  const checking = useRef(false);

  const requireLogin = useCallback((then: (user: ClientCustomer) => void) => {
    if (checking.current) return;
    checking.current = true;
    void refreshCustomer()
      .then((current) => {
        if (current) then(current);
        else {
          setRound((n) => n + 1);
          setPending(() => then);
        }
      })
      .finally(() => {
        checking.current = false;
      });
  }, []);

  const dialog = (
    <LoginDialog
      round={round}
      open={pending !== null}
      onClose={() => setPending(null)}
      onDone={(u) => {
        const then = pending;
        setPending(null);
        setCustomer(u);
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
  onDone: (user: ClientCustomer) => void;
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
      <DemoBanner bare />
      {open && <LoginPanel key={round} heading="h3" onDone={onDone} intro="طلبك محفوظ كما هو، وبعد الدخول نرسله مباشرة." />}
    </dialog>
  );
}
