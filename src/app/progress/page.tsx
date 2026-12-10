import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TopBar } from "@/components/shell/TopBar";
import { Icon } from "@/components/ui/Icon";
import { OWNER_TODOS, REPORT, ROUND2, STEPS, V2, V21, type StepStatus } from "./progress-data";
import "./progress.css";

export const metadata: Metadata = {
  ...pageMetadata({ title: "لوحة المنجز", description: "حالة خطوات نسخة الإطلاق، في المعاينة فقط.", noindex: true }),
  robots: { index: false, follow: false, nocache: true },
};

const STATUS: Record<StepStatus, { label: string; className: string }> = {
  done: { label: "منجزة", className: "tag tag-accent" },
  doing: { label: "قيد العمل", className: "tag tag-outline" },
  todo: { label: "لم تبدأ", className: "tag tag-dashed" },
};

/** بطاقة خطوة: رقمها، وعنوانها، وحالتها، وسطر بما تغيّر، وروابط صفحاتها */
function StepCard({
  mark,
  spoken,
  title,
  status,
  summary,
  pages,
}: {
  /** ما يظهر في المربع: «3» أو «م1-2» */
  mark: string;
  /** ما يُقرأ قبل العنوان */
  spoken: string;
  title: string;
  status: StepStatus;
  summary: string;
  pages: { href: string; label: string }[];
}) {
  return (
    <li className="card prog-step">
      <div className="prog-step-hd">
        <span className="prog-n" aria-hidden="true">
          {mark}
        </span>
        <h3 className="prog-title">
          <span className="sr-only">{spoken}: </span>
          {title}
        </h3>
        <span className={STATUS[status].className}>{STATUS[status].label}</span>
      </div>
      {summary && <p className="prog-say">{summary}</p>}
      {pages.length > 0 && (
        <ul className="prog-links">
          {pages.map((page) => (
            <li key={page.href}>
              <Link href={page.href} className="sec-link">
                {page.label}
                <Icon name="chevronLeft" size={18} strokeWidth={2} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * لوحة المنجز: مراحل النسخة v2.1 (docs/brief-v2.1.md) ثم v2.0 وخطوات الجولة 2 وv1.1، بحالتها وروابط
 * صفحاتها، وقائمة TODO_OWNER. ممنوعة في الإنتاج: نشرة Vercel للإنتاج تبنيها 404.
 */
export default function ProgressPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  // المراحل الأربع (م1 إلى م4)، وبعدها بطاقة القبول والنشر («نشر»)
  const stages = V21.filter((s) => s.id.startsWith("م"));
  const done = stages.filter((s) => s.status === "done").length;

  return (
    <>
      <TopBar />
      <main id="main" className="screen">
        <div className="page prog">
          <header className="prog-head">
            <h1 className="tab-title">لوحة المنجز</h1>
            <p className="lead-note">
              النسخة v2.1 (الثبات والشريط العلوي والحجز المتعدد والسرعة) على الفرع <span className="t-data">{REPORT.branch}</span>: المنجز {done} من{" "}
              {stages.length} مراحل،
              وآخر تحديث <span className="t-data">{REPORT.updatedAt}</span>. هذه الصفحة في المعاينة فقط ولا تُفهرس.
            </p>
          </header>

          <section aria-labelledby="v21-title" className="prog-round">
            <h2 id="v21-title" className="sec-title">
              النسخة v2.1 — الثبات والشريط العلوي والحجز المتعدد والسرعة
            </h2>
            <ol className="prog-steps">
              {V21.map((step) => (
                <StepCard key={step.id} mark={step.id} spoken={step.id} title={step.title} status={step.status} summary={step.summary} pages={step.pages} />
              ))}
            </ol>
          </section>

          <section aria-labelledby="v2-title" className="prog-round">
            <h2 id="v2-title" className="sec-title">
              النسخة v2.0 (ميزان وكهرباء): منجزة
            </h2>
            <ol className="prog-steps">
              {V2.map((step) => (
                <StepCard key={step.id} mark={step.id} spoken={step.id} title={step.title} status={step.status} summary={step.summary} pages={step.pages} />
              ))}
            </ol>
          </section>

          <section aria-labelledby="round2-title" className="prog-round">
            <h2 id="round2-title" className="sec-title">
              الجولة 2 (تطوير التصميم): منجزة
            </h2>
            <ol className="prog-steps">
              {ROUND2.map((step) => (
                <StepCard key={step.id} mark={step.id} spoken={step.id} title={step.title} status={step.status} summary={step.summary} pages={step.pages} />
              ))}
            </ol>
          </section>

          <section aria-labelledby="round1-title" className="prog-round">
            <h2 id="round1-title" className="sec-title">
              نسخة الإطلاق v1.1 — منجزة
            </h2>
            <ol className="prog-steps">
              {STEPS.map((step) => (
                <StepCard
                  key={step.n}
                  mark={String(step.n)}
                  spoken={`الخطوة ${step.n}`}
                  title={step.title}
                  status={step.status}
                  summary={step.summary}
                  pages={step.pages}
                />
              ))}
            </ol>
          </section>

          <section aria-labelledby="todo-title" className="prog-todo">
            <h2 id="todo-title" className="sec-title">
              معلومات ناقصة من المالك (TODO_OWNER)
            </h2>
            <div className="card prog-table-wrap">
              <table className="prog-table">
                <thead>
                  <tr>
                    <th scope="col">المعلومة</th>
                    <th scope="col">مكانها</th>
                    <th scope="col">لين تتوفر</th>
                  </tr>
                </thead>
                <tbody>
                  {OWNER_TODOS.map((todo) => (
                    <tr key={todo.item}>
                      <td>{todo.item}</td>
                      <td className="t-data prog-where">{todo.where}</td>
                      <td>{todo.meanwhile}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
