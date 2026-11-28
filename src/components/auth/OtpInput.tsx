"use client";

import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from "react";
import { Icon } from "@/components/ui/Icon";
import { toArabicDigits } from "@/lib/format";

const ORDINALS = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن"];

/** أرقام عربية أو لاتينية ← لاتينية فقط */
function onlyDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
}

export interface OtpHandle {
  /** يفرّغ الخانات ويرجع التركيز للأولى — بعد كود خطأ */
  reset: () => void;
  focus: () => void;
}

/**
 * خانات كود التحقق (docs/brief-v1.2.md §4.15): خانة لكل رقم، وعددها خاصية (4 الآن، و6 لاحقاً بلا
 * إعادة تصميم). الترتيب LTR. الكتابة تنقل للخانة التالية، وBackspace يرجع، واللصق أو تعبئة
 * الجوال للكود كاملاً يتوزع على الخانات، ومع آخر رقم يُستدعى onComplete.
 *
 * في الليلي خط دائرة يمر خلف الخانات (زخرفي، يظهر بالرمز --otp-wire): من عقدة كهرمانية يساراً
 * إلى عقدة صاعقة يميناً، ويتلوّن كهرمانياً حتى آخر خانة معبأة (--n من --len)، وتضيء عقدة
 * الصاعقة عند اكتمال الكود الصحيح.
 */
export function OtpInput({
  length,
  onChange,
  onComplete,
  invalid = false,
  success = false,
  disabled = false,
  handle,
}: {
  length: number;
  onChange?: (code: string) => void;
  onComplete: (code: string) => void;
  /** كود خطأ: اهتزاز خفيف (CSS) */
  invalid?: boolean;
  /** كود صحيح: حالة نجاح قصيرة قبل الانتقال */
  success?: boolean;
  disabled?: boolean;
  handle?: Ref<OtpHandle>;
}) {
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length }, () => ""));
  const cells = useRef<(HTMLInputElement | null)[]>([]);
  const onCompleteRef = useRef(onComplete);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onChangeRef.current = onChange;
  });

  useImperativeHandle(
    handle,
    () => ({
      reset: () => {
        setDigits(Array.from({ length }, () => ""));
        cells.current[0]?.focus();
      },
      focus: () => cells.current[0]?.focus(),
    }),
    [length],
  );

  function commit(next: string[], focusIndex: number) {
    setDigits(next);
    const code = next.join("");
    onChangeRef.current?.(code);
    cells.current[Math.min(focusIndex, length - 1)]?.focus();
    if (next.every((d) => d !== "")) onCompleteRef.current(code);
  }

  /** ما كُتب أو لُصق في خانة: رقم واحد يملؤها، وأكثر يتوزع من عندها */
  function write(index: number, raw: string) {
    const typed = onlyDigits(raw);
    const next = [...digits];
    if (typed === "") {
      next[index] = "";
      setDigits(next);
      onChangeRef.current?.(next.join(""));
      return;
    }
    // كود كامل (لصق أو تعبئة تلقائية) يبدأ من الخانة الأولى أينما كان التركيز
    const start = typed.length >= length ? 0 : index;
    const chars = typed.slice(0, length - start).split("");
    chars.forEach((char, offset) => {
      next[start + offset] = char;
    });
    commit(next, start + chars.length);
  }

  function onKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && digits[index] === "" && index > 0) {
      e.preventDefault();
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      onChangeRef.current?.(next.join(""));
      cells.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      cells.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      e.preventDefault();
      cells.current[index + 1]?.focus();
    }
  }

  const filled = digits.filter(Boolean).length;

  return (
    <div className={`otp-wrap${success ? " is-ok" : ""}`} dir="ltr" style={{ "--n": filled, "--len": length } as CSSProperties}>
      <span className="otp-wire" aria-hidden="true" />
      <span className="otp-wire otp-wire-on" aria-hidden="true" />
      <span className="otp-node otp-node-start" aria-hidden="true" />
      <span className="otp-node otp-node-end" aria-hidden="true">
        <Icon name="zap" size={14} />
      </span>
      <div
        className={`otp${invalid ? " is-wrong" : ""}${success ? " is-ok" : ""}`}
        role="group"
        aria-label={`كود التحقق من ${toArabicDigits(length)} أرقام`}
        dir="ltr"
        style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}
      >
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              cells.current[i] = el;
            }}
            className={`otp-cell${digit ? " is-filled" : ""}`}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            name={`code-${i + 1}`}
            autoComplete={i === 0 ? "one-time-code" : "off"}
            spellCheck={false}
            aria-label={`الرقم ${ORDINALS[i] ?? toArabicDigits(i + 1)}`}
            aria-invalid={invalid || undefined}
            readOnly={disabled}
            value={digit}
            onChange={(e) => write(i, e.target.value)}
            onKeyDown={(e) => onKeyDown(i, e)}
            onFocus={(e) => e.target.select()}
          />
        ))}
      </div>
    </div>
  );
}
