"use client";

import { useEffect, useRef, useState } from "react";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { isTextEntry, viewportShift, visibleEdgeShift } from "@/lib/viewport-shift";

/** طرق العلاج التي تُجرَّب على الشريط التجريبي: واحدة في كل مرة */
type Treatment = "none" | "offset" | "edge" | "nudge";

const TREATMENTS: readonly { value: Treatment; label: string; hint: string }[] = [
  { value: "none", label: "بلا علاج", hint: "الشريط كما يرسمه المتصفح" },
  { value: "offset", label: "إزاحة بمقدار offsetTop", hint: "طريقة الموقع الآن: الشريط ينزل بمقدار الإزاحة العالقة" },
  { value: "edge", label: "تثبيت على حافة النافذة المرئية", hint: "الشريط يتبع أسفل ما تراه، حتى فوق لوحة المفاتيح" },
  { value: "nudge", label: "تحريك التمرير بعد الخروج من الخانة", hint: "تمرير بكسل واحد ورجوعه ليعيد المتصفح الحساب" },
];

/** الرمز الذي يقرؤه الشريط التجريبي وحده — حارس الموقع العام يكتب ‎--vv-shift ولا يُمس هنا */
const BAR_TOKEN = "--vvlab-shift";
/** قراءة دورية: الحالة العالقة قد لا تطلق أي حدث */
const POLL_MS = 250;

interface Readings {
  innerHeight: number;
  height: number | null;
  offsetTop: number | null;
  pageTop: number | null;
  scale: number | null;
  scrollY: number;
  barTop: number;
  barBottom: number;
  /** بُعد أسفل الشريط عن أسفل النافذة المرئية: صفر = ملتصق بأسفل ما يراه العميل */
  gap: number | null;
  editing: boolean;
  /** ما كتبه حارس الموقع على <html> */
  guard: string;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function read(bar: HTMLElement): Readings {
  const viewport = window.visualViewport;
  const rect = bar.getBoundingClientRect();
  return {
    innerHeight: window.innerHeight,
    height: viewport ? round(viewport.height) : null,
    offsetTop: viewport ? round(viewport.offsetTop) : null,
    pageTop: viewport ? round(viewport.pageTop) : null,
    scale: viewport ? round(viewport.scale) : null,
    scrollY: round(window.scrollY),
    barTop: round(rect.top),
    barBottom: round(rect.bottom),
    gap: viewport ? round(viewport.offsetTop + viewport.height - rect.bottom) : null,
    editing: isTextEntry(document.activeElement),
    guard: document.documentElement.style.getPropertyValue("--vv-shift").trim() || "0px",
  };
}

function same(a: Readings | null, b: Readings): boolean {
  return a !== null && (Object.keys(b) as (keyof Readings)[]).every((key) => a[key] === b[key]);
}

function shiftFor(treatment: Treatment): number {
  const viewport = window.visualViewport;
  if (!viewport) return 0;
  if (treatment === "offset") {
    return viewportShift({ offsetTop: viewport.offsetTop, scale: viewport.scale, editing: isTextEntry(document.activeElement) });
  }
  if (treatment === "edge") {
    return visibleEdgeShift({ offsetTop: viewport.offsetTop, height: viewport.height, innerHeight: window.innerHeight });
  }
  return 0;
}

const show = (value: number | null): string => (value === null ? "غير مدعوم" : String(value));

function report(treatment: Treatment, r: Readings): string {
  const name = TREATMENTS.find((t) => t.value === treatment)?.label ?? treatment;
  return [
    "ترست درايف: قراءات فحص نافذة العرض",
    `الطريقة: ${name}`,
    `innerHeight: ${r.innerHeight}`,
    `visualViewport.height: ${show(r.height)}`,
    `visualViewport.offsetTop: ${show(r.offsetTop)}`,
    `visualViewport.pageTop: ${show(r.pageTop)}`,
    `visualViewport.scale: ${show(r.scale)}`,
    `scrollY: ${r.scrollY}`,
    `bar.top: ${r.barTop}`,
    `bar.bottom: ${r.barBottom}`,
    `bar.gap: ${show(r.gap)}`,
    `editing: ${r.editing ? "yes" : "no"}`,
    `--vv-shift: ${r.guard}`,
    `userAgent: ${navigator.userAgent}`,
  ].join("\n");
}

/** ينسخ النص، ولو منع المتصفح الحافظة يجرّب الطريقة القديمة من حقل مؤقت */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.className = "sr-only";
    document.body.appendChild(field);
    field.select();
    let done = false;
    try {
      done = document.execCommand("copy");
    } catch {
      done = false;
    }
    field.remove();
    return done;
  }
}

/**
 * مختبر نافذة العرض (docs/brief-v2.1.md §3) لصفحة /styleguide/viewport: خانة كتابة، وشريط تجريبي
 * ثابت أسفل الشاشة، وقراءات حية، وأزرار تبدّل طريقة العلاج على الشريط التجريبي وحده. يُفتح على
 * الآيفون الذي يظهر فيه الخلل، وتُرسل قراءاته. حارس الموقع العام (ViewportGuard) يبقى بقاعدته.
 */
export function ViewportLab() {
  const barRef = useRef<HTMLDivElement>(null);
  const [treatment, setTreatment] = useState<Treatment>("offset");
  const [readings, setReadings] = useState<Readings | null>(null);
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const treatmentRef = useRef<Treatment>(treatment);
  const latest = useRef<Readings | null>(null);

  useEffect(() => {
    treatmentRef.current = treatment;
  }, [treatment]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const viewport = window.visualViewport;
    let frame = 0;

    const apply = () => {
      frame = 0;
      const shift = shiftFor(treatmentRef.current);
      if (shift !== 0) bar.style.setProperty(BAR_TOKEN, `${shift}px`);
      else bar.style.removeProperty(BAR_TOKEN);
      const next = read(bar);
      if (same(latest.current, next)) return;
      latest.current = next;
      setReadings(next);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(apply);
    };
    // «تحريك التمرير»: بكسل واحد ثم رجوعه في الإطار التالي، فيعيد المتصفح حساب النافذة المرئية
    const nudge = () => {
      if (treatmentRef.current !== "nudge") return;
      const step = window.scrollY > 0 ? -1 : 1;
      window.scrollBy(0, step);
      requestAnimationFrame(() => window.scrollBy(0, -step));
    };
    const onFocusOut = () => {
      nudge();
      schedule();
    };

    schedule();
    const poll = window.setInterval(schedule, POLL_MS);
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", onFocusOut);
    window.addEventListener("pageshow", schedule);
    window.addEventListener("orientationchange", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      window.clearInterval(poll);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("pageshow", schedule);
      window.removeEventListener("orientationchange", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      if (frame !== 0) cancelAnimationFrame(frame);
      bar.style.removeProperty(BAR_TOKEN);
    };
  }, []);

  async function copy() {
    const bar = barRef.current;
    if (!bar) return;
    const ok = await copyText(report(treatment, read(bar)));
    setCopied(ok ? "done" : "failed");
  }

  const r = readings;
  const rows: { name: string; note: string; value: string }[] = [
    { name: "innerHeight", note: "ارتفاع نافذة التخطيط", value: r ? String(r.innerHeight) : "—" },
    { name: "visualViewport.height", note: "ارتفاع ما تراه", value: r ? show(r.height) : "—" },
    { name: "visualViewport.offsetTop", note: "الإزاحة: صفر في الحالة السليمة", value: r ? show(r.offsetTop) : "—" },
    { name: "visualViewport.pageTop", note: "موضع ما تراه من أول الصفحة", value: r ? show(r.pageTop) : "—" },
    { name: "visualViewport.scale", note: "التكبير: 1 بلا تكبير", value: r ? show(r.scale) : "—" },
    { name: "scrollY", note: "تمرير الصفحة", value: r ? String(r.scrollY) : "—" },
    { name: "bar.top", note: "أعلى الشريط التجريبي", value: r ? String(r.barTop) : "—" },
    { name: "bar.bottom", note: "أسفل الشريط التجريبي", value: r ? String(r.barBottom) : "—" },
    { name: "bar.gap", note: "بُعد الشريط عن أسفل ما تراه: صفر = في مكانه", value: r ? show(r.gap) : "—" },
    { name: "--vv-shift", note: "ما كتبه حارس الموقع", value: r ? r.guard : "—" },
  ];

  return (
    <>
      <div className="form-block">
        <label className="label" htmlFor="vvlab-field">
          خانة كتابة للتجربة
        </label>
        <input id="vvlab-field" name="vvlab-field" className="input" type="text" autoComplete="off" placeholder="اضغط هنا لتطلع لوحة المفاتيح" />
        <p className="hint">اكتب أي شي، ثم أنزل لوحة المفاتيح وراقب الشريط التجريبي أسفل الشاشة.</p>
      </div>

      <div className="form-block">
        <Choice<Treatment>
          legend="طريقة العلاج على الشريط التجريبي"
          name="vvlab-treatment"
          variant="cards"
          value={treatment}
          onChange={setTreatment}
          options={TREATMENTS.map((t) => ({ value: t.value, label: t.label, hint: t.hint }))}
        />
      </div>

      <section className="card vvlab-readings" aria-labelledby="vvlab-readings-title">
        <div className="vvlab-readings-head">
          <h2 id="vvlab-readings-title" className="sec-title">
            القراءات الحية
          </h2>
          <span className="vvlab-focus" data-on={r?.editing ? "1" : undefined}>
            {r ? (r.editing ? "التركيز في خانة كتابة" : "التركيز خارج خانات الكتابة") : "تحتاج JavaScript"}
          </span>
        </div>
        <dl className="vvlab-grid">
          {rows.map((row) => (
            <div key={row.name} className="cell vvlab-cell">
              <dt>
                <span className="vvlab-name" dir="ltr" translate="no">
                  {row.name}
                </span>
                <span className="vvlab-note">{row.note}</span>
              </dt>
              <dd className="t-data" dir="ltr" data-reading={row.name}>
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="vvlab-copy">
          <button type="button" className="btn btn-secondary" onClick={copy}>
            <Icon name="copy" size={18} />
            انسخ القراءات
          </button>
          <p className="hint" role="status">
            {copied === "done" ? "انتسخت القراءات. الصقها في رسالة واتساب." : copied === "failed" ? "ما قدرنا ننسخ. صوّر الشاشة بدلها." : ""}
          </p>
        </div>
      </section>

      <div className="vvlab-ruler" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="vvlab-mark">
            <span className="num">{(i + 1) * 200}</span>
          </span>
        ))}
      </div>

      <div ref={barRef} className="vvlab-bar" data-treatment={treatment}>
        <div className="vvlab-bar-in">
          <span className="vvlab-bar-title">شريط تجريبي ثابت</span>
          <span className="vvlab-bar-sub">{TREATMENTS.find((t) => t.value === treatment)?.label}</span>
          {/* أهم قراءتين داخل الشريط نفسه، فتظهران في أي صورة شاشة مهما كان موضع التمرير */}
          {r ? (
            <span className="vvlab-bar-data t-data" dir="ltr" translate="no">
              offsetTop {show(r.offsetTop)}, gap {show(r.gap)}
            </span>
          ) : null}
        </div>
      </div>
    </>
  );
}
