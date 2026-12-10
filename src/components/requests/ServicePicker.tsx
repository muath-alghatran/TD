"use client";

import { useEffect, useId, useRef } from "react";
import { CheckCard, CheckCards } from "@/components/ui/CheckCards";
import { Icon } from "@/components/ui/Icon";
import type { ServiceGroup } from "@/lib/data/services";
import { OTHER_SERVICE_KEY, OTHER_SERVICE_LABEL, PROBLEM_MAX, PROBLEM_MIN, problemValid, selectionToRequest } from "@/lib/request-services";

/** خيار «أخرى» بعد المجموعتين: لمن عنده مشكلة ثانية أو مو متأكد من الخدمة */
const OTHER_OPTION = {
  value: OTHER_SERVICE_KEY,
  label: OTHER_SERVICE_LABEL,
  hint: "عندك مشكلة ثانية، أو مو متأكد وش الخدمة؟ اكتبها لنا ونحددها معك.",
};

/**
 * خانة «الخدمة» في الحجز (برومت v2.1، القسم 6): خدمة أو أكثر ببطاقات اختيار حقيقية في مجموعتين
 * بعنوانيهما (الميزان ثم الكهرباء)، وبعدهما «أخرى» وتحتها خانة «اكتب المشكلة» الإلزامية.
 * تحت العنوان «السعر بعد التأكيد» مرة واحدة، ثم سطر «اخترت»: الخدمات المختارة شرائح بترتيب
 * اختيارها، ولكل شريحة زر حذف بهدف 44. الحالة عند الأب: picked مفاتيح بترتيب الاختيار (ومنها
 * «other»)، وproblem يبقى محفوظاً لو أُلغيت «أخرى» ثم رجعت.
 */
export function ServicePicker({
  groups,
  priceLine,
  picked,
  onPickedChange,
  problem,
  onProblemChange,
  showErrors,
}: {
  /** خدمات الحجز مجموعتين: الميزان ثم الكهرباء */
  groups: ServiceGroup[];
  /** «السعر بعد التأكيد» — النص الموحد من جدول الخدمات */
  priceLine: string;
  picked: readonly string[];
  onPickedChange: (next: string[]) => void;
  problem: string;
  onProblemChange: (next: string) => void;
  /** بعد محاولة الإرسال: تظهر رسالتا «اختر خدمة واحدة على الأقل» و«اكتب المشكلة» */
  showErrors: boolean;
}) {
  const id = useId();
  const rootRef = useRef<HTMLFieldSetElement>(null);
  // موضع الشريحة المحذوفة: بعد الحذف ينتقل التركيز لزر حذف الشريحة التي حلّت مكانها
  const focusAfterDelete = useRef<number | null>(null);

  const services = groups.flatMap((g) => g.services);
  const selection = selectionToRequest(picked, services, problem);
  const otherPicked = picked.includes(OTHER_SERVICE_KEY);
  const problemError = showErrors && otherPicked && !problemValid(problem);

  useEffect(() => {
    const index = focusAfterDelete.current;
    if (index === null) return;
    focusAfterDelete.current = null;
    const root = rootRef.current;
    if (!root) return;
    const buttons = root.querySelectorAll<HTMLButtonElement>(".svc-chip-del");
    // الشريحة التالية، وإلا السابقة، وإلا أول خانة خدمة — التركيز لا يسقط على الصفحة
    (buttons[index] ?? buttons[index - 1] ?? root.querySelector<HTMLInputElement>('input[type="checkbox"]'))?.focus();
  }, [picked]);

  function toggle(key: string) {
    onPickedChange(picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key]);
  }

  function remove(key: string, index: number) {
    focusAfterDelete.current = index;
    onPickedChange(picked.filter((k) => k !== key));
  }

  return (
    <fieldset ref={rootRef} className="form-block choice-set svc-groups">
      <legend className="label">الخدمة</legend>
      <p className="svc-priceline">{priceLine}</p>
      {/* سطر «اخترت» مرسوم دائماً بارتفاع صف شرائح، فاختيار أول بطاقة لا يدفع البطاقات تحت الإصبع */}
      <div className="svc-picked">
        <span id={`${id}-picked`} className="svc-picked-k">
          اخترت
        </span>
        {selection ? (
          <ul className="svc-chips" aria-labelledby={`${id}-picked`}>
            {selection.services.map((s, i) => {
              const key = s.service_slug ?? OTHER_SERVICE_KEY;
              return (
                <li key={key} className="svc-chip">
                  <span className="svc-chip-name">{s.label}</span>
                  <button type="button" className="svc-chip-del" aria-label={`احذف ${s.label}`} onClick={() => remove(key, i)}>
                    <Icon name="x" size={16} strokeWidth={2} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <span className="svc-picked-empty">ما اخترت خدمة للحين</span>
        )}
      </div>

      {/* خانات اختيار حقيقية: كل بطاقة محطة Tab، والمسافة تختار وتلغي */}
      {groups.map((g) => (
        <CheckCards<string>
          key={g.key}
          legend={g.name}
          name="service"
          values={picked}
          onToggle={toggle}
          className="services-choice svc-group"
          options={g.services.map((s) => ({ value: s.slug, label: s.name, hint: s.hint }))}
        />
      ))}
      <div className="choice-cards svc-other">
        <CheckCard<string> option={OTHER_OPTION} name="service" checked={otherPicked} onToggle={toggle} />
      </div>

      {otherPicked && (
        <div className="svc-problem">
          <label className="label" htmlFor={`${id}-problem`}>
            اكتب المشكلة
          </label>
          <textarea
            id={`${id}-problem`}
            name="problem"
            autoComplete="off"
            className="textarea"
            rows={3}
            required
            minLength={PROBLEM_MIN}
            maxLength={PROBLEM_MAX}
            aria-invalid={problemError ? true : undefined}
            aria-describedby={problemError ? `${id}-problem-hint ${id}-problem-error` : `${id}-problem-hint`}
            value={problem}
            onChange={(e) => onProblemChange(e.target.value)}
            placeholder="مثل: صوت طقطقة من قدام مع المطبات"
          />
          <p id={`${id}-problem-hint`} className="hint">
            من {PROBLEM_MIN} إلى {PROBLEM_MAX} حرف، ونرد عليك بالخدمة المناسبة.
          </p>
          {problemError && (
            <p id={`${id}-problem-error`} className="form-error" role="alert">
              اكتب المشكلة.
            </p>
          )}
        </div>
      )}
      {showErrors && picked.length === 0 && (
        <p className="form-error" role="alert">
          اختر خدمة واحدة على الأقل.
        </p>
      )}
    </fieldset>
  );
}
