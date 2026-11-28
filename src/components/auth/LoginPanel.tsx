"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { DEMO_CODE, isValidCode, isValidName, isValidPhone, normalizePhone, signIn } from "@/lib/demo/auth";
import type { DemoUser } from "@/lib/demo/types";
import { useNowSeconds } from "@/lib/use-now";
import { OtpInput, type OtpHandle } from "./OtpInput";

/** مدة حالة النجاح قبل الانتقال */
const SUCCESS_MS = 360;

/** مهلة «إعادة الإرسال» بالثواني */
const RESEND_SECONDS = 45;

/** 45 ← «0:45» */
function minutesClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

type Step = "phone" | "code";

/** مؤشر الخطوتين: «رقمك» ثم «الكود» */
function LoginSteps({ step }: { step: Step }) {
  const onCode = step === "code";
  return (
    <ol className="login-steps" aria-label="خطوات الدخول">
      <li className={`login-step${onCode ? " is-done" : " is-current"}`} aria-current={onCode ? undefined : "step"}>
        <span className="login-step-dot" aria-hidden="true">
          {onCode ? <Icon name="check" size={14} strokeWidth={3} /> : "1"}
        </span>
        رقمك
        {onCode && <span className="sr-only"> (تمّت)</span>}
      </li>
      <li className={`login-step-line${onCode ? " is-done" : ""}`} aria-hidden="true" />
      <li className={`login-step${onCode ? " is-current" : ""}`} aria-current={onCode ? "step" : undefined}>
        <span className="login-step-dot" aria-hidden="true">
          2
        </span>
        الكود
      </li>
    </ol>
  );
}

/**
 * الدخول برقم الجوال (docs/brief-v1.2.md §4.15) — قالب واحد للخطوتين: مؤشر «رقمك» ثم «الكود»،
 * وتحته البطاقة. الخطوة الأولى الاسم والجوال، والثانية خانات كود التحقق: التأكيد تلقائي مع آخر
 * رقم، و«إعادة الإرسال» بعد 45 ثانية، و«تغيير الرقم» يرجع والرقم معبأ.
 * في العرض التجريبي لا يُرسل شيء، والكود 0000 مكتوب في شريط العرض التجريبي.
 */
export function LoginPanel({
  onDone,
  intro,
  heading = "h1",
  codeLength = DEMO_CODE.length,
}: {
  onDone: (user: DemoUser) => void;
  /** السطر تحت عنوان خطوة الرقم */
  intro?: string;
  /** h1 في صفحة الدخول، و h3 داخل النافذة (عنوانها h2) */
  heading?: "h1" | "h3";
  /** عدد أرقام الكود: 4 الآن، ويصير 6 مع الكود الحقيقي */
  codeLength?: number;
}) {
  const id = useId();
  const Heading = heading;
  const [step, setStep] = useState<Step>("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [ok, setOk] = useState(false);
  /** متى يُسمح بإعادة الإرسال (ثوانٍ منذ epoch) */
  const [resendAt, setResendAt] = useState(0);
  const now = useNowSeconds();
  const otpRef = useRef<OtpHandle>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const backToPhone = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (step === "code") otpRef.current?.focus();
    else if (backToPhone.current) {
      backToPhone.current = false;
      phoneRef.current?.focus();
    }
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
      phoneRef.current?.focus();
      return;
    }
    setPhone(normalized);
    setError(null);
    setCode("");
    setResendAt(Math.floor(Date.now() / 1000) + RESEND_SECONDS);
    setStep("code");
  }

  async function verify(value: string) {
    if (busy) return;
    if (value.length < codeLength) {
      otpRef.current?.focus();
      return;
    }
    if (!isValidCode(value)) {
      setError("الكود غير صحيح. اكتبه مرة ثانية.");
      setWrong(true);
      setCode("");
      otpRef.current?.reset();
      return;
    }
    // حالة نجاح قصيرة (أقل من 400ms) قبل حفظ الدخول والانتقال
    setBusy(true);
    setError(null);
    setOk(true);
    await new Promise((resolve) => setTimeout(resolve, SUCCESS_MS));
    // أُغلقت النافذة أثناء حالة النجاح: لا دخول ولا إرسال
    if (!mounted.current) return;
    const user = await signIn({ name, phone, code: value });
    setBusy(false);
    if (user) onDone(user);
    else setOk(false);
  }

  function changeNumber() {
    backToPhone.current = true;
    setStep("phone");
    setCode("");
    setError(null);
    setWrong(false);
  }

  const resendLeft = now === null ? RESEND_SECONDS : Math.max(0, resendAt - now);

  return (
    <div className="login-panel">
      <LoginSteps step={step} />

      {step === "phone" ? (
        <form className="card login-card" onSubmit={sendCode} noValidate>
          <div className="login-head">
            <span className="tile-ic login-ic">
              <Icon name="user" size={26} strokeWidth={1.75} />
            </span>
            <div className="login-head-text">
              <Heading className="login-title">ادخل برقم جوالك</Heading>
              {intro && <p className="login-sub">{intro}</p>}
            </div>
          </div>

          <div className="login-fields">
            <div>
              <label className="label" htmlFor={`${id}-name`}>
                الاسم
              </label>
              <input
                ref={nameRef}
                id={`${id}-name`}
                name="name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder="مثل: سعد"
              />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-phone`}>
                رقم الجوال
              </label>
              <input
                ref={phoneRef}
                id={`${id}-phone`}
                name="phone"
                type="tel"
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
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block">
            أرسل كود التحقق
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </button>
        </form>
      ) : (
        <form
          className="card login-card"
          onSubmit={(e) => {
            e.preventDefault();
            void verify(code);
          }}
          noValidate
        >
          <div className="login-top">
            <div className="login-head">
              <span className="tile-ic login-ic">
                <Icon name="messageCheck" size={26} strokeWidth={1.75} />
              </span>
              <div className="login-head-text">
                <Heading className="login-title">أدخل كود التحقق</Heading>
                <p className="login-sub" role="status">
                  أرسلنا لك كود التحقق على واتساب
                </p>
              </div>
            </div>
            <div className="cell login-num">
              <span className="login-num-value" translate="no">
                {phone}
              </span>{" "}
              <button type="button" className="login-link" onClick={changeNumber}>
                تغيير الرقم
              </button>
            </div>
          </div>

          <OtpInput
            handle={otpRef}
            length={codeLength}
            invalid={wrong}
            success={ok}
            disabled={ok}
            onChange={(value) => {
              setCode(value);
              if (value !== "") {
                setWrong(false);
                setError(null);
              }
            }}
            onComplete={(value) => void verify(value)}
          />

          <div className="login-resend">
            <span>ما وصلك الكود؟</span>{" "}
            {resendLeft > 0 ? (
              <span>
                إعادة الإرسال بعد{" "}
                <span className="login-resend-time" role="timer">
                  {minutesClock(resendLeft)}
                </span>
              </span>
            ) : (
              // في العرض التجريبي لا يُرسل شيء: يعيد العدّاد فقط
              <button type="button" className="login-link" onClick={() => setResendAt(Math.floor(Date.now() / 1000) + RESEND_SECONDS)}>
                إعادة الإرسال
              </button>
            )}
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block" aria-disabled={busy}>
            تأكيد الدخول
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </button>
        </form>
      )}

      <p className="login-foot">بالدخول تتابع طلباتك وتحفظ سياراتك في كراجي</p>
    </div>
  );
}
