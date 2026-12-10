import type { RequestRow } from "@/lib/demo/types";
import { requestProblem, requestServices } from "@/lib/request-services";

/**
 * خدمات الطلب كاملة والمشكلة التي كتبها العميل مع «أخرى» — عرض واحد لكل الشاشات التي تتبع
 * الحجز (طلباتي، التتبع، بطاقة الطلب النشط، اللوحة ونموذج الاعتماد). الطلب بخدمة واحدة وبلا
 * مشكلة لا يرسم شيئاً: عنوانه يكفي، فتبقى شاشاته كما كانت.
 *
 * - variant="facts": صفّا «الخدمات» و«المشكلة» بشكل dt/dd. inList = داخل dl قائمة في الشاشة،
 *   وبدونها يرسم dl خاصاً به.
 * - variant="lines": سطران من spans لمكان لا يقبل إلا نصاً (داخل زر أو رابط).
 */
export function RequestServices({
  request,
  variant = "facts",
  inList = false,
  className,
}: {
  request: Pick<RequestRow, "service_key" | "service_label" | "services" | "problem_text">;
  variant?: "facts" | "lines";
  inList?: boolean;
  className?: string;
}) {
  const services = requestServices(request);
  const problem = requestProblem(request);
  const many = services.length > 1;
  if (!many && !problem) return null;

  if (variant === "lines") {
    return (
      <span className={`req-svc req-svc-lines${className ? ` ${className}` : ""}`}>
        {many && (
          <span className="req-svc-line">
            <span className="req-svc-k">الخدمات:</span> {services.map((s) => s.label).join("، ")}
          </span>
        )}
        {problem && (
          <span className="req-svc-line">
            <span className="req-svc-k">المشكلة:</span> {problem}
          </span>
        )}
      </span>
    );
  }

  const facts = (
    <>
      {many && (
        <div className="req-svc-fact">
          <dt>الخدمات</dt>
          <dd>
            <ul className="req-svc-list">
              {services.map((s) => (
                <li key={`${s.sort}-${s.label}`}>{s.label}</li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {problem && (
        <div className="req-svc-fact">
          <dt>المشكلة</dt>
          <dd className="req-svc-problem">{problem}</dd>
        </div>
      )}
    </>
  );
  if (inList) return facts;
  return <dl className={`req-svc req-svc-facts${className ? ` ${className}` : ""}`}>{facts}</dl>;
}
