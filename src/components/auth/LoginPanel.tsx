"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import { DEMO_CODE, isValidName, isValidPhone, normalizePhone, signIn } from "@/lib/demo/auth";
import type { DemoUser } from "@/lib/demo/types";

/**
 * الدخول برقم الجوال: الرقم 05xxxxxxxx والاسم، ثم «أرسلنا لك كود التحقق على واتساب».
 * في العرض التجريبي لا يُرسل شيء، والكود 0000 مكتوب في الشريط.
 */
export function LoginPanel({ onDone, intro }: { onDone: (user: DemoUser) => void; intro?: string }) {
  const id = useId();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  function sendCode(e: FormEvent) {
    e.preventDefault();
    const normalized = normalizePhone(phone);
    if (!isValidName(name)) {
      setError("اكتب اسمك عشان نخاطبك فيه.");
      nameRef.current?.focus();
      return;
    }
    if (!isValidPhone(normalized)) {
      setError("رقم الجوال يبدأ بـ 05 ومن عشرة أرقام، مثل 0551234567.");
      return;
    }
    setPhone(normalized);
    setError(null);
    setStep("code");
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const user = await signIn({ name, phone, code });
    setBusy(false);
    if (!user) {
      setError("الكود غير صحيح. اكتبه مرة ثانية.");
      codeRef.current?.select();
      return;
    }
    setError(null);
    onDone(user);
  }

  return (
    <div className="login-panel">
      {step === "phone" ? (
        <form onSubmit={sendCode} noValidate>
          {intro && <p className="lead-note" style={{ marginTop: 0 }}>{intro}</p>}
          <div className="form-block" style={{ marginTop: 14 }}>
            <label className="label" htmlFor={`${id}-name`}>
              الاسم
            </label>
            <input
              ref={nameRef}
              id={`${id}-name`}
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              placeholder="مثل: سعد"
            />
          </div>
          <div className="form-block">
            <label className="label" htmlFor={`${id}-phone`}>
              رقم الجوال
            </label>
            <input
              id={`${id}-phone`}
              className="input ltr-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="05xxxxxxxx"
              dir="ltr"
              aria-describedby={`${id}-phone-hint`}
            />
            <p id={`${id}-phone-hint`} className="hint">
              نرسل لك كود التحقق على واتساب.
            </p>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block blueprint" style={{ marginTop: 16 }}>
            <Corners />
            <Icon name="messageCircle" size={20} />
            أرسل كود التحقق
          </button>
        </form>
      ) : (
        <form onSubmit={verify} noValidate>
          <div className="login-sent" role="status">
            <Icon name="check" size={18} />
            <span>
              أرسلنا لك كود التحقق على واتساب إلى <span className="t-data">{phone}</span>
            </span>
          </div>
          <p className="demo-code-note">
            عرض تجريبي: الكود <b className="t-data">{DEMO_CODE}</b>
          </p>
          <div className="form-block">
            <label className="label" htmlFor={`${id}-code`}>
              كود التحقق
            </label>
            <input
              ref={codeRef}
              id={`${id}-code`}
              className="input ltr-input code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="••••"
              dir="ltr"
              maxLength={6}
            />
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block blueprint" style={{ marginTop: 16 }} aria-disabled={busy}>
            <Corners />
            <Icon name="user" size={20} />
            تأكيد الدخول
          </button>
          <button
            type="button"
            className="sec-link login-back"
            onClick={() => {
              setStep("phone");
              setCode("");
              setError(null);
            }}
          >
            تغيير الرقم
          </button>
        </form>
      )}
    </div>
  );
}
