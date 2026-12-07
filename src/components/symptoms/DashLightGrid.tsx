import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { DASH_LIGHT_COLORS, dashLightHref, type DashLightRow } from "@/lib/data";
import { DashLightIcon } from "./DashLightIcon";

/**
 * «لمبات الطبلون»: شبكة الرموز العامة الثمانية. لكل لمبة رمزها على بلاطة عدّاد غامقة بلونها
 * الحقيقي، واسمها، ولونها كلمة (لا لوناً فقط)، ومعناها، وهل تكمّل ولا توقف، وإجراؤها رابط حقيقي:
 * الحمراء لطلب السطحة، والصفراء لحجز خدمتها. محتوى ظاهر كله بلا JavaScript.
 */
export function DashLightGrid({ lights }: { lights: DashLightRow[] }) {
  return (
    <section className="lamp-sec" aria-labelledby="lamps-title">
      <h2 id="lamps-title" className="sec-title">
        لمبات الطبلون
      </h2>
      <p className="lead-note">الحمراء توقّف عندها، والصفراء تكمّل بهدوء وتحجز فحص.</p>
      <ul className="lamp-grid">
        {lights.map((light) => {
          const color = DASH_LIGHT_COLORS[light.color];
          const stop = light.color === "red";
          return (
            <li key={light.id} id={`lamp-${light.id}`} className="card lamp" data-color={light.color}>
              <div className="lamp-head">
                <span className="lamp-tile">
                  <DashLightIcon symbol={light.id} />
                </span>
                <div className="lamp-id">
                  <h3 className="lamp-name">{light.name}</h3>
                  <p className="lamp-state">
                    <span className="tag tag-neutral">{color.name}</span> <span className="lamp-drive">{color.drive}</span>
                  </p>
                </div>
              </div>
              <p className="lamp-meaning">{light.meaning}</p>
              <Link href={dashLightHref(light)} className={`btn ${stop ? "btn-primary" : "btn-secondary"} lamp-act`}>
                <Icon name={stop ? "truck" : "calendarCheck"} size={20} />
                {light.action}
                <span className="visually-hidden">: لمبة {light.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
