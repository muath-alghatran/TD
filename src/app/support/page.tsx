import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { FaqSection } from "@/components/home/FaqSection";
import { ActionBar } from "@/components/shell/ActionBar";
import { PageHead } from "@/components/shell/PageHead";
import { TopBar } from "@/components/shell/TopBar";
import { Icon, type IconName } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { getSite, listFaq } from "@/lib/data";
import { hoursSentence } from "@/lib/hours";
import { HELLO_MESSAGE, buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { PageTransition } from "@/components/shell/PageTransition";

export const metadata: Metadata = pageMetadata({
  title: "الدعم والتواصل",
  description: `تواصل مع ${CENTER.legalName} في ${CENTER.city} على واتساب أو بالاتصال، وتعرف على الدوام والموقع، وإجابات أسئلة الدفع والضمان والطلبات.`,
  path: "/support",
});

const QUICK: { href: string; label: string; hint: string; icon: IconName }[] = [
  { href: "/orders", label: "طلباتي", hint: "مراحل طلبك وموعده", icon: "route" },
  { href: "/booking", label: "حجز موعد", hint: "ميزان أو كهرباء، واختر اليوم والوقت", icon: "calendarCheck" },
  { href: "/keys", label: "متجر المفاتيح", hint: "طقم مفاتيح مع البرمجة", icon: "key" },
  { href: "/tow", label: "طلب سطحة", hint: "لتعطل التشغيل والأعطال الكهربائية", icon: "truck" },
  { href: "/about", label: "هوية ترست درايف", hint: "من نحن والتزاماتنا", icon: "shield" },
];

export default async function SupportPage() {
  const [site, faq] = await Promise.all([getSite(), listFaq("support")]);
  const whatsapp = buildWhatsAppLink(HELLO_MESSAGE);
  return (
    <>
      <TopBar back="/" />
      <PageTransition>
        <main id="main" className="screen has-actionbar">
          <div className="page">
            <PageHead title="الدعم والتواصل" />
            <p className="lead-note" style={{ marginTop: 20 }}>
              نرد عليك على واتساب، أو اتصل بنا مباشرة. رسالتك تصل للفريق في {site.legal_name} بـ{site.city}.
            </p>

            <section className="card" style={{ marginTop: 18 }} aria-label="طرق التواصل">
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="contact-row">
                <span className="box-ic">
                  <Icon name="messageCircle" size={22} />
                </span>
                <span>
                  <span className="t-disp" style={{ display: "block", fontSize: 16 }}>
                    واتساب
                  </span>{" "}
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>أسرع طريقة للتواصل وإرسال الصور</span>
                </span>
                <Icon name="chevronLeft" size={18} className="chev" />
              </a>
              <a href={`tel:${CENTER.phoneTel}`} className="contact-row">
                <span className="box-ic">
                  <Icon name="phone" size={22} />
                </span>
                <span>
                  <span className="t-disp" style={{ display: "block", fontSize: 16 }}>
                    اتصال مباشر
                  </span>{" "}
                  <span className="t-data" style={{ fontSize: 13, color: "var(--muted)" }}>
                    {CENTER.phoneDisplay}
                  </span>
                </span>
                <Icon name="chevronLeft" size={18} className="chev" />
              </a>
              {CENTER.mapUrl && (
                <a href={CENTER.mapUrl} target="_blank" rel="noopener noreferrer" className="contact-row">
                  <span className="box-ic">
                    <Icon name="mapPin" size={22} />
                  </span>
                  <span>
                    <span className="t-disp" style={{ display: "block", fontSize: 16 }}>
                      الموقع على الخريطة
                    </span>{" "}
                    <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      {site.address ?? `${site.legal_name}، ${site.city}`}
                    </span>
                  </span>
                  <Icon name="chevronLeft" size={18} className="chev" />
                </a>
              )}
              <div className="contact-row">
                <span className="box-ic">
                  <Icon name="clock" size={22} />
                </span>
                <span>
                  <span className="t-disp" style={{ display: "block", fontSize: 16 }}>
                    الدوام
                  </span>{" "}
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>{hoursSentence(site)}</span>
                </span>
              </div>
            </section>

            <h2 className="sec-title" style={{ marginTop: 30 }}>
              طلبات سريعة
            </h2>
            <nav className="card" style={{ marginTop: 12 }} aria-label="طلبات سريعة">
              {QUICK.map((item) => (
                <Link key={item.href} href={item.href} className="contact-row">
                  <Icon name={item.icon} size={22} className="car-ic" />
                  <span>
                    <span className="t-disp" style={{ display: "block", fontSize: 16 }}>
                      {item.label}
                    </span>{" "}
                    <span style={{ fontSize: 12.5, color: "var(--muted)" }}>{item.hint}</span>
                  </span>
                  <Icon name="chevronLeft" size={18} className="chev" />
                </Link>
              ))}
            </nav>

            <FaqSection id="faq" items={faq} className="faq-sec faq-anchor" />
          </div>
        </main>
        <ActionBar>
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg">
            <Icon name="messageCircle" size={20} />
            راسلنا على واتساب
          </a>
          <a href={`tel:${CENTER.phoneTel}`} className="btn btn-secondary btn-icon" aria-label="اتصال مباشر">
            <Icon name="phone" size={20} />
          </a>
        </ActionBar>
      </PageTransition>
    </>
  );
}
