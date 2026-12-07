import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { FaqRow } from "@/lib/data/faq";
import { HELLO_MESSAGE, buildWhatsAppLink } from "@/lib/whatsapp-requests";

/**
 * قائمة أسئلة قابلة للطي — في الرئيسية والدعم وصفحات العروض والمفاتيح. details/summary يعمل
 * بلا JavaScript وبلوحة المفاتيح، والسؤال الأول مفتوح.
 */
export function FaqList({ items }: { items: Pick<FaqRow, "id" | "q" | "a">[] }) {
  return (
    <div className="faq" data-reveal>
      {items.map((item, i) => (
        <details key={item.id} className="faq-item" open={i === 0}>
          <summary>
            <span className="faq-q">{item.q}</span>
            <Icon name="chevronDown" size={20} className="faq-chev" />
          </summary>
          <p className="faq-a">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

/**
 * «أسئلة ممكن تخطر في بالك» — الأسئلة من src/data/faq.ts عبر listFaq(). القائمة الكاملة في
 * الدعم فقط؛ الرئيسية والهوية تعرضان أهم ثلاثة وتمرّران moreHref فيظهر رابط «كل الأسئلة».
 */
export function FaqSection({ items, className, moreHref, id }: { items: FaqRow[]; className?: string; moreHref?: string; id?: string }) {
  return (
    <section id={id} className={className} aria-labelledby="faq-title">
      <h2 id="faq-title" className="sec-title">
        أسئلة ممكن تخطر في بالك
      </h2>
      <FaqList items={items} />
      {moreHref && (
        <Link href={moreHref} className="btn btn-secondary faq-all">
          كل الأسئلة
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
      )}
      <p className="faq-more">
        عندك سؤال ثاني؟{" "}
        <a href={buildWhatsAppLink(HELLO_MESSAGE)} target="_blank" rel="noopener noreferrer" className="sec-link">
          اسألنا على واتساب
          <Icon name="chevronLeft" size={15} />
        </a>
      </p>
    </section>
  );
}
