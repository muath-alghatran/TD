"use client";

import { useId, type ReactNode } from "react";

export interface ChoiceOption<T extends string> {
  value: T;
  label: ReactNode;
  /** سطر صغير تحت الاسم */
  hint?: ReactNode;
  disabled?: boolean;
}

/**
 * مجموعة اختيار بأزرار راديو حقيقية (الأسهم تنقل بينها، وTab يدخلها مرة واحدة)، بشكل
 * أزرار متجاورة «seg» أو بطاقات «cards». الراديو نفسه مخفي بصرياً والتركيز ظاهر على الإطار.
 */
export function Choice<T extends string>({
  legend,
  options,
  value,
  onChange,
  variant = "seg",
  name,
  hideLegend = false,
  className,
}: {
  legend: ReactNode;
  options: ChoiceOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** seg: أزرار صغيرة متجاورة · split: خياران بعرض متساوٍ · cards: بطاقات عمودية */
  variant?: "seg" | "split" | "cards";
  name?: string;
  hideLegend?: boolean;
  className?: string;
}) {
  const autoName = useId();
  return (
    <fieldset className={`choice-set choice-${variant}${className ? ` ${className}` : ""}`}>
      <legend className={hideLegend ? "sr-only" : "label"}>{legend}</legend>
      <div className="choice-row">
        {options.map((opt) => (
          <label key={opt.value} className={`choice-opt${opt.disabled ? " is-disabled" : ""}`}>
            <input
              type="radio"
              className="sr-only"
              name={name ?? autoName}
              value={opt.value}
              checked={value === opt.value}
              disabled={opt.disabled}
              onChange={() => onChange(opt.value)}
            />
            <span className="choice-face">
              <span className="choice-label">{opt.label}</span>
              {opt.hint && (
                <>
                  {" "}
                  <span className="choice-hint">{opt.hint}</span>
                </>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
