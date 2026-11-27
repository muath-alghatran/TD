import { Corners } from "@/components/ui/Corners";
import { Icon, type IconName } from "@/components/ui/Icon";

/** لا تكرر محطات «من طلبك إلى التسليم» ولا الأسئلة: وعود العمل نفسه */
const PROMISES: { icon: IconName; text: string }[] = [
  { icon: "check", text: "لا نبدأ إلا بموافقتك" },
  { icon: "badgeCheck", text: "جودتان واضحتان: وكالة أو درجة أولى" },
  { icon: "scrollText", text: "ضمان مكتوب يشمل القطعة والتركيب معاً" },
  { icon: "camera", text: "صور الشغل توصلك من الورشة على واتساب" },
  { icon: "truck", text: "سطحة مجانية عند موافقتك على السعر" },
];

/** وعودنا على الطريق: بطاقات في شبكة تلتف — عمودان على الجوال، وخمسة على الكمبيوتر */
export function PromisesRail() {
  return (
    <section className="page" aria-labelledby="promises-title">
      <h2 id="promises-title" className="sec-title" style={{ marginTop: 32 }}>
        وعودنا على الطريق
      </h2>
      <ul className="promise-grid">
        {PROMISES.map((p) => (
          <li key={p.text} className="blueprint promise-card">
            <Corners />
            <Icon name={p.icon} size={22} />
            <div>{p.text}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
