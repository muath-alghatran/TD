"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { loginHint, sendCustomerCode, verifyCustomerCode } from "@/lib/actions/auth";
import { OTP_LENGTH, RESEND_SECONDS } from "@/lib/db/auth/constants";
import { CUSTOMER_MESSAGES } from "@/lib/db/auth/messages";
import type { ClientCustomer, LoginHint, OtpChannel } from "@/lib/db/auth/types";
import { isSaudiMobile, normalizePhone } from "@/lib/domain/address";
import { getGaragedVehicles } from "@/lib/garage";
import { useNowSeconds } from "@/lib/use-now";
import { LoginMark } from "./LoginMark";
import { OtpInput, type OtpHandle } from "./OtpInput";

/** مدة حالة النجاح قبل الانتقال */
const SUCCESS_MS = 360;

/** 45 ← «0:45» */
function minutesClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * القاعدة المحلية تعمل حين لا يُربط مشروع Supabase بمتغيريه العامين (src/lib/db/driver.ts): وحدها تسأل
 * الخادم عن تلميح أرقام الاختبار، فلا يُرسل الموقع المربوط نداءً زائداً مع كل فتح للدخول.
 */
const MAYBE_LOCAL = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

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

/** تلميح أرقام الاختبار — في القاعدة المحلية وحدها، والكود لا يظهر في غيرها */
function TestHint({ hint, step }: { hint: LoginHint; step: Step }) {
  return (
    <div className="demo-note login-test-hint" role="note">
      <Icon name="info" size={18} strokeWidth={1.75} />
      {step === "phone" ? (
        <span className="demo-note-text">
          <span>
            <b>أرقام الاختبار</b> من{" "}
            <b className="demo-code" translate="no">
              {hint.firstPhone}
            </b>{" "}
            إلى{" "}
            <b className="demo-code" translate="no">
              {hint.lastPhone}
            </b>
          </span>
          <span>
            وكود التحقق{" "}
            <b className="demo-code" translate="no">
              {hint.code}
            </b>
          </span>
        </span>
      ) : (
        <span>
          كود الاختبار{" "}
          <b className="demo-code" translate="no">
            {hint.code}
          </b>
        </span>
      )}
    </div>
  );
}

/**
 * الدخول برقم الجوال (docs/brief-v1.2.md §4.15، وبرومت v3.0 §3) — قالب واحد للخطوتين: مؤشر «رقمك» ثم
 * «الكود»، وتحته البطاقة. الخطوة الأولى الاسم والجوال، والثانية خانات كود التحقق (6): التأكيد تلقائي مع
 * آخر رقم، و«إعادة الإرسال» بعد 45 ثانية، و«تغيير الرقم» يرجع والرقم معبأ.
 *
 * الإرسال والتحقق في الخادم (Server Actions): Supabase Phone OTP، أو أرقام الاختبار في القاعدة المحلية
 * (وتلميحها ظاهر هناك فقط). بعد التحقق يُنشأ صف العميل بالاسم، وتُرفع سيارات «كراجي» من الجهاز لحسابه.
 */
export function LoginPanel({
  onDone,
  intro,
  heading = "h1",
  codeLength = OTP_LENGTH,
  hint,
}: {
  onDone: (user: ClientCustomer) => void;
  /** السطر تحت عنوان خطوة الرقم */
  intro?: string;
  /** h1 في صفحة الدخول، و h3 داخل النافذة (عنوانها h2) */
  heading?: "h1" | "h3";
  /** عدد أرقام الكود (6) */
  codeLength?: number;
  /** تلميح أرقام الاختبار من الخادم؛ غائب = يُسأل عنه الخادم في القاعدة المحلية، وnull = لا تلميح */
  hint?: LoginHint | null;
}) {
  const id = useId();
  const Heading = heading;
  const [step, setStep] = useState<Step>("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [ok, setOk] = useState(false);
  const [channel, setChannel] = useState<OtpChannel>("whatsapp");
  const [fetchedHint, setFetchedHint] = useState<LoginHint | null>(null);
  /** متى يُسمح بإعادة الإرسال (ثوانٍ منذ epoch) */
  const [resendAt, setResendAt] = useState(0);
  const now = useNowSeconds();
  const otpRef = useRef<OtpHandle>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const backToPhone = useRef(false);
  const mounted = useRef(true);
  const shownHint = hint === undefined ? fetchedHint : hint;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (hint !== undefined || !MAYBE_LOCAL) return;
    let live = true;
    loginHint().then(
      (value) => {
        if (live) setFetchedHint(value);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [hint]);

  useEffect(() => {
    if (step === "code") otpRef.current?.focus();
    else if (backToPhone.current) {
      backToPhone.current = false;
      phoneRef.current?.focus();
    }
  }, [step]);

  /** يرسل الكود للرقم المكتوب. true = أُرسل */
  async function requestCode(forName: string, forPhone: string): Promise<boolean> {
    setSending(true);
    try {
      const res = await sendCustomerCode({ name: forName, phone: forPhone });
      if (!mounted.current) return false;
      if (!res.ok) {
        setError(res.error);
        if (res.field === "name") nameRef.current?.focus();
        else if (res.field === "phone") {
          if (step === "code") changeNumber();
          else phoneRef.current?.focus();
        }
        return false;
      }
      setPhone(res.phone);
      setChannel(res.channel);
      setResendAt(Math.floor(Date.now() / 1000) + res.resendAfter);
      return true;
    } catch {
      if (mounted.current) setError(CUSTOMER_MESSAGES.sendFailed);
      return false;
    } finally {
      if (mounted.current) setSending(false);
    }
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const normalized = normalizePhone(phone);
    if (name.trim().length < 2) {
      setError(CUSTOMER_MESSAGES.name);
      nameRef.current?.focus();
      return;
    }
    if (!isSaudiMobile(normalized)) {
      setError(CUSTOMER_MESSAGES.phone);
      phoneRef.current?.focus();
      return;
    }
    setPhone(normalized);
    setError(null);
    if (!(await requestCode(name, normalized))) return;
    setCode("");
    setWrong(false);
    setStep("code");
  }

  async function resend() {
    setError(null);
    setWrong(false);
    if (await requestCode(name, phone)) {
      setCode("");
      otpRef.current?.reset();
    }
  }

  async function verify(value: string) {
    if (busy || ok) return;
    if (value.length < codeLength) {
      otpRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    let res: Awaited<ReturnType<typeof verifyCustomerCode>>;
    try {
      res = await verifyCustomerCode({ name, phone, code: value, garage: getGaragedVehicles() });
    } catch {
      res = { ok: false, error: CUSTOMER_MESSAGES.failed };
    }
    // أُغلقت النافذة أثناء التحقق: لا انتقال ولا إرسال
    if (!mounted.current) return;
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      if (res.wrong) {
        setWrong(true);
        setCode("");
        otpRef.current?.reset();
      }
      return;
    }
    // حالة نجاح قصيرة (أقل من 400ms) قبل الانتقال
    setOk(true);
    await new Promise((resolve) => setTimeout(resolve, SUCCESS_MS));
    if (!mounted.current) return;
    setBusy(false);
    onDone(res.customer);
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
        <form className="card login-card" onSubmit={sendCode} noValidate aria-busy={sending || undefined}>
          <div className="login-head">
            <LoginMark icon="user" />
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
                maxLength={60}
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
                maxLength={20}
                aria-describedby={`${id}-phone-hint`}
              />
              <p id={`${id}-phone-hint`} className="hint">
                نرسل لك كود التحقق على واتساب.
              </p>
            </div>
          </div>

          {shownHint && <TestHint hint={shownHint} step="phone" />}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block" aria-disabled={sending || undefined}>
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
          aria-busy={busy || undefined}
        >
          <div className="login-top">
            <div className="login-head">
              <LoginMark icon="messageCheck" />
              <div className="login-head-text">
                <Heading className="login-title">أدخل كود التحقق</Heading>
                <p className="login-sub" role="status">
                  {channel === "sms" ? "أرسلنا لك كود التحقق برسالة نصية" : "أرسلنا لك كود التحقق على واتساب"}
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
            disabled={busy || ok}
            onChange={(value) => {
              setCode(value);
              if (value !== "") {
                setWrong(false);
                setError(null);
              }
            }}
            onComplete={(value) => void verify(value)}
          />

          {shownHint && <TestHint hint={shownHint} step="code" />}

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
              <button type="button" className="login-link" onClick={() => void resend()} aria-disabled={sending || undefined}>
                إعادة الإرسال
              </button>
            )}
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block" aria-disabled={busy || undefined}>
            تأكيد الدخول
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </button>
        </form>
      )}

      <p className="login-foot">بالدخول تتابع طلباتك وتحفظ سياراتك في كراجي</p>
    </div>
  );
}
