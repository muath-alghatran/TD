"use client";

import type { ReactNode } from "react";
import { Icon } from "./Icon";

export interface CheckOption<T extends string> {
  value: T;
  label: ReactNode;
  /** سطر صغير تحت الاسم */
  hint?: ReactNode;
}

/**
 * بطاقة اختيار واحدة بخانة اختيار حقيقية (checkbox): الخانة مخفية بصرياً والتركيز ظاهر على وجه
 * البطاقة، وفي البطاقة مربع علامة ظاهر (فارغ، أو فيه ✓) فلا يعتمد الاختيار على اللون وحده.
 * كل بطاقة محطة Tab، والمسافة تختار وتلغي.
 */
export function CheckCard<T extends string>({
  option,
  checked,
  onToggle,
  name,
}: {
  option: CheckOption<T>;
  checked: boolean;
  onToggle: (value: T) => void;
  name?: string;
}) {
  return (
    <label className="choice-opt check-opt">
      <input type="checkbox" className="sr-only" name={name} value={option.value} checked={checked} onChange={() => onToggle(option.value)} />
      <span className="choice-face check-face">
        <span className="check-mark" aria-hidden="true">
          <Icon name="check" size={16} strokeWidth={2.4} />
        </span>
        <span className="check-text">
          <span className="choice-label">{option.label}</span>
          {option.hint && (
            <>
              {" "}
              <span className="choice-hint">{option.hint}</span>
            </>
          )}
        </span>
      </span>
    </label>
  );
}

/**
 * مجموعة بطاقات اختيار متعدد بعنوانها (fieldset وlegend) وبنفس شكل بطاقات Choice «cards».
 * values بترتيب الاختيار، وonToggle يضيف المفتاح أو يحذفه.
 */
export function CheckCards<T extends string>({
  legend,
  options,
  values,
  onToggle,
  name,
  hideLegend = false,
  className,
}: {
  legend: ReactNode;
  options: CheckOption<T>[];
  values: readonly T[];
  onToggle: (value: T) => void;
  name?: string;
  hideLegend?: boolean;
  className?: string;
}) {
  return (
    <fieldset className={`choice-set choice-cards check-cards${className ? ` ${className}` : ""}`}>
      <legend className={hideLegend ? "sr-only" : "label"}>{legend}</legend>
      <div className="choice-row">
        {options.map((opt) => (
          <CheckCard key={opt.value} option={opt} checked={values.includes(opt.value)} onToggle={onToggle} name={name} />
        ))}
      </div>
    </fieldset>
  );
}
