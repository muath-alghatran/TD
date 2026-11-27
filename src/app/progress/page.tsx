import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Corners } from "@/components/ui/Corners";
import { Icon } from "@/components/ui/Icon";
import { toArabicDigits } from "@/lib/format";
import { OWNER_TODOS, REPORT, STEPS, type StepStatus } from "./progress-data";

export const metadata: Metadata = {
  ...pageMetadata({ title: "لوحة المنجز", description: "حالة خطوات نسخة الإطلاق، في المعاينة فقط.", noindex: true }),
  robots: { index: false, follow: false, nocache: true },
};

const STATUS: Record<StepStatus, { label: string; className: string }> = {
  done: { label: "منجزة", className: "tag tag-accent" },
  doing: { label: "قيد العمل", className: "tag tag-outline" },
  todo: { label: "لم تبدأ", className: "tag tag-dashed" },
};

/**
 * لوحة المنجز: الخطوات من 0 إلى 8 وحالتها وروابط صفحاتها، وقائمة TODO_OWNER.
 * ممنوعة في الإنتاج: نشرة Vercel للإنتاج تبنيها 404.
 */
export default function ProgressPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  const done = STEPS.filter((s) => s.status === "done").length;

  return (
    <main className="screen">
      <div className="page prog">
        <header className="prog-head">
          <h1 className="tab-title">لوحة المنجز</h1>
          <p className="lead-note">
            التقرير {toArabicDigits(REPORT.number)} على الفرع <span className="t-data">{REPORT.branch}</span>. المنجز{" "}
            {toArabicDigits(done)} من {toArabicDigits(STEPS.length)} خطوات. هذه الصفحة في المعاينة فقط ولا تُفهرس.
          </p>
        </header>

        <ol className="prog-steps">
          {STEPS.map((step) => (
            <li key={step.n} className="blueprint prog-step">
              <Corners />
              <div className="prog-step-hd">
                <span className="prog-n" aria-hidden="true">
                  {toArabicDigits(step.n)}
                </span>
                <h2 className="prog-title">
                  <span className="sr-only">الخطوة {toArabicDigits(step.n)}: </span>
                  {step.title}
                </h2>
                <span className={STATUS[step.status].className}>{STATUS[step.status].label}</span>
              </div>
              {step.summary && <p className="prog-say">{step.summary}</p>}
              {step.pages.length > 0 && (
                <ul className="prog-links">
                  {step.pages.map((page) => (
                    <li key={page.href}>
                      <Link href={page.href} className="sec-link">
                        {page.label}
                        <Icon name="chevronLeft" size={15} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>

        <section aria-labelledby="todo-title" className="prog-todo">
          <h2 id="todo-title" className="sec-title">
            معلومات ناقصة من المالك (TODO_OWNER)
          </h2>
          <div className="prog-table-wrap">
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
  );
}
