"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { Icon } from "@/components/ui/Icon";
import { startMfaEnrollment, verifyStaffMfa } from "@/lib/actions/auth";
import { TOTP_LENGTH } from "@/lib/db/auth/constants";
import type { MfaEnrollResult, StaffFormState } from "@/lib/db/auth/types";
import { LoginMark } from "../LoginMark";
import { OtpInput, type OtpHandle } from "../OtpInput";

const INITIAL: StaffFormState = { error: null };

/** «ABCD EFGH …» — المفتاح بمجموعات من 4 للكتابة اليدوية */
function grouped(secret: string): string {
  return secret.replace(/=+$/, "").replace(/(.{4})/g, "$1 ").trim();
}

/**
 * تطبيق التحقق (TOTP) للقائد ولمن فُرض عليه:
 * - enroll: أول مرة — رمز QR (من رابط otpauth) والمفتاح يدوياً، ثم أول كود يؤكد التسجيل.
 * - challenge: كل دخول — الكود الحالي من التطبيق.
 * الكود 6 خانات بنفس خانات دخول العميل، ومع آخر رقم يُرسل النموذج. بعده الجلسة aal2.
 */
export function StaffMfaForm({ mode, next }: { mode: "enroll" | "challenge"; next: string }) {
  const [state, formAction, pending] = useActionState(verifyStaffMfa, INITIAL);
  const [enrollment, setEnrollment] = useState<MfaEnrollResult | null>(null);
  /** آخر خطأ كتب بعده الموظف من جديد: الخانات ترجع عادية مع أول رقم */
  const [seenError, setSeenError] = useState<StaffFormState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<OtpHandle>(null);
  const started = useRef(false);

  // التسجيل يبدأ مرة واحدة عند فتح الصفحة (والسر الجديد يحذف غير المؤكد القديم)
  useEffect(() => {
    if (mode !== "enroll" || started.current) return;
    started.current = true;
    startMfaEnrollment().then(setEnrollment, () => setEnrollment({ ok: false, error: "ما قدرنا نبدأ التفعيل. حدّث الصفحة وجرّب مرة ثانية." }));
  }, [mode]);

  // كود خطأ: تفريغ الخانات والتركيز على الأولى
  useEffect(() => {
    if (state.error) otpRef.current?.reset();
  }, [state]);

  const factorId = enrollment?.ok ? enrollment.factorId : "";
  const ready = mode === "challenge" || Boolean(enrollment?.ok);

  return (
    <form ref={formRef} className="card login-card" action={formAction} aria-busy={pending || undefined}>
      <div className="login-head">
        <LoginMark icon="shield" />
        <div className="login-head-text">
          <h1 className="login-title">{mode === "enroll" ? "فعّل تطبيق التحقق" : "تطبيق التحقق"}</h1>
          <p className="login-sub">
            {mode === "enroll" ? "تطبيق التحقق إلزامي لحسابك، ويُفعَّل مرة واحدة من جوالك." : "اكتب الكود الحالي من تطبيق التحقق على جوالك."}
          </p>
        </div>
      </div>

      {mode === "enroll" && (
        <ol className="steps">
          <li>ثبّت تطبيق تحقق على جوالك، مثل Google Authenticator أو Microsoft Authenticator.</li>
          <li>
            <span>
              امسح الرمز بالتطبيق، أو اكتب المفتاح يدوياً.
              {enrollment === null && (
                <span className="hint" role="status" style={{ display: "block" }}>
                  نجهّز الرمز…
                </span>
              )}
              {enrollment?.ok === false && (
                <span className="form-error" role="alert" style={{ display: "block" }}>
                  {enrollment.error}
                </span>
              )}
              {enrollment?.ok && (
                <span style={{ display: "grid", gap: 10, marginTop: 10, justifyItems: "start" }}>
                  {/* رابط بيانات SVG مولّد في الخادم: لا يحتاج تحسين الصور */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={enrollment.qr} alt="رمز QR لإضافة حسابك في تطبيق التحقق" width={176} height={176} className="cell" style={{ padding: 8, background: "#fff" }} />
                  <span style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <code className="t-data" dir="ltr" translate="no" style={{ overflowWrap: "anywhere" }}>
                      {grouped(enrollment.secret)}
                    </code>
                    <CopyButton value={enrollment.secret} what="مفتاح تطبيق التحقق" />
                  </span>
                </span>
              )}
            </span>
          </li>
          <li>اكتب الكود المكوّن من 6 أرقام من التطبيق.</li>
        </ol>
      )}

      <OtpInput
        handle={otpRef}
        length={TOTP_LENGTH}
        invalid={Boolean(state.error) && seenError !== state}
        disabled={pending || !ready}
        onChange={(value) => {
          if (codeRef.current) codeRef.current.value = value;
          if (value !== "") setSeenError(state);
        }}
        onComplete={(value) => {
          if (codeRef.current) codeRef.current.value = value;
          formRef.current?.requestSubmit();
        }}
      />
      <input ref={codeRef} type="hidden" name="code" defaultValue="" />
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next} />

      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-lg btn-block" aria-disabled={pending || !ready || undefined}>
        {mode === "enroll" ? "فعّل التحقق وكمّل" : "تأكيد"}
        <Icon name="chevronLeft" size={18} strokeWidth={2} />
      </button>
    </form>
  );
}
