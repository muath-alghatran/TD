import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { SYMPTOM_URGENCY_LINES, symptomBookingHref, type ServiceRow, type SymptomGroup, type SymptomRow } from "@/lib/data";

/**
 * عرَض واحد: الشكوى بلهجة العميل في السطر، وتحتها ثلاثة أشياء فقط — «الأقرب» بجملة، والخدمة
 * المقترحة مع سطر الأولوية، وزر يحجزها والعرَض مكتوب في الملاحظات. details/summary أصلي فيعمل
 * بلا JavaScript، وname يخلّي المفتوح واحداً.
 */
function SymptomItem({ symptom, service }: { symptom: SymptomRow; service: ServiceRow }) {
  return (
    <details id={symptom.id} name="symptom" className="sym-item">
      <summary>
        <span className="sym-q">{symptom.text}</span>
        <Icon name="chevronDown" size={20} className="sym-chev" />
      </summary>
      <div className="sym-a">
        <p className="sym-near">{symptom.note}</p>
        <div className="cell sym-svc">
          <span className="tile-ic sym-svc-ic">
            <Icon name={service.icon} size={22} strokeWidth={1.75} />
          </span>
          <p className="sym-svc-text">
            <span className="sym-svc-k">الخدمة المقترحة</span> <span className="sym-svc-name">{service.name}</span>{" "}
            <span className="sym-svc-hint">{SYMPTOM_URGENCY_LINES[symptom.urgency]}</span>
          </p>
        </div>
        <div className="sym-acts">
          <Link href={symptomBookingHref(symptom)} className="btn btn-primary sym-book">
            <Icon name="calendarCheck" size={20} />
            احجز {service.name}
          </Link>
          {symptom.urgency === "now" ? (
            <Link href="/tow" className="btn btn-secondary">
              <Icon name="truck" size={20} />
              اطلب سطحة
            </Link>
          ) : null}
          {symptom.service_slug === "keys" ? (
            <Link href="/keys" className="btn btn-secondary">
              <Icon name="key" size={20} />
              اطلب طقم مفاتيح
            </Link>
          ) : null}
        </div>
      </div>
    </details>
  );
}

/** الأعراض في مجموعتين: الميزان وعضلات السيارة، ثم الكهرباء */
export function SymptomList({ groups, services }: { groups: SymptomGroup[]; services: Record<string, ServiceRow> }) {
  return (
    <div className="sym-groups">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`sym-group-${group.key}`}>
          <h2 id={`sym-group-${group.key}`} className="sec-title">
            {group.name}
          </h2>
          <ul className="card sym-list">
            {group.symptoms.map((symptom) => {
              const service = services[symptom.service_slug];
              return service ? (
                <li key={symptom.id}>
                  <SymptomItem symptom={symptom} service={service} />
                </li>
              ) : null;
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
