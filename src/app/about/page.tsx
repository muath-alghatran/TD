import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Image from "next/image";
import Link from "next/link";
import { BrandSignature, Shield } from "@/components/brand/Brand";
import { IdentityPlate } from "@/components/shell/IdentityPlate";
import { TabBar } from "@/components/shell/TabBar";
import { Icon } from "@/components/ui/Icon";
import { FaqSection } from "@/components/home/FaqSection";
import { CENTER, COMMITMENTS, FACADE_FOCUS, FACADE_PHOTO, TEAM, WORKSHOP_PHOTOS } from "@/lib/center-info";
import { getSite, listFaq } from "@/lib/data";
import { hoursSentence } from "@/lib/hours";
import { HELLO_MESSAGE, buildWhatsAppLink } from "@/lib/whatsapp-requests";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";

export const metadata: Metadata = pageMetadata({
  title: "هوية ترست درايف",
  description: `${CENTER.legalName} في ${CENTER.city}: ${CENTER.specialty} لكل السيارات. نؤمن بأن الموثوقية تبدأ من الوضوح والشفافية.`,
  path: "/about",
});

/**
 * هوية ترست درايف: واجهة المركز الحقيقية بصبغة فولاذية وعليها توقيع العلامة · نص «من نحن» كما اعتمده المركز وفقرة
 * التخصصين · لوحة تعريف المركز · «التزاماتنا» (وحدها، بلا «كيف نعمل» المكررة لها) · ورقة تماس
 * لصور الورشة وختم «بإدارة سعودية» · أهم ثلاثة أسئلة مع رابط للباقي (docs/brief-v2.0.md §3 و§9).
 */
export default async function AboutPage() {
  const [site, faq] = await Promise.all([getSite(), listFaq("home")]);
  const showSheet = WORKSHOP_PHOTOS.length >= 3;

  return (
    <>
      <TopBar />
      <PageTransition>
        <main id="main" className="screen has-tabbar">
          <section className="about-hero hero steel" aria-label="ترست درايف">
            <div className="hero-media duotone">
              <Image
                src={FACADE_PHOTO}
                alt="واجهة مركز ترست درايف في حائل"
                fill
                sizes="100vw"
                loading="eager"
                fetchPriority="high"
                style={{ objectFit: "cover", objectPosition: FACADE_FOCUS }}
              />
            </div>
            <div className="hero-shade" />
            <div className="hero-body">
              <div className="page">
                {/* توقيع العلامة (docs/brief-v2.1.md §5): اللمسة الجريئة الوحيدة في الصفحة */}
                <BrandSignature title={CENTER.nameAr} heading enter />
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="tag">
                    <Icon name="badgeCheck" size={13} />
                    بإدارة سعودية
                  </span>
                </div>
              </div>
            </div>
          </section>

          <div className="page">
            <p className="kicker" style={{ marginTop: 26 }}>
              من نحن
            </p>
            <p className="prose" style={{ marginTop: 12 }}>
              {CENTER.identity}
            </p>
            <p className="prose about-specialty">
              <b>تخصصنا الحالي:</b> ميزان وكهرباء السيارات لكل السيارات. في الميزان نضبط زوايا الكفرات بجهاز الكمبيوتر،
              ونفحص عضلات السيارة ونبدّلها. وفي الكهرباء نفحص بالأجهزة، ونبدّل البطارية والدينمو والسلف، ونشتغل على الحساسات
              والأنوار والفيوزات والمكيف قطعه وكهربته، ونوفر طقم مفاتيح مع برمجته. وتستلم مع سيارتك الكشفية: قراءات الكهرباء
              وزوايا الميزان قبل الشغل وبعده.
            </p>

            {/* لوحة تعريف المركز (docs/brief-v2.0.md §9) — مكان بطاقة «المركز»، والدوام تحتها */}
            <div className="about-plate">
              <IdentityPlate site={site} id="about-identity" />
              <p className="hint">الدوام: {hoursSentence(site)}</p>
              {site.address && <p className="hint">العنوان: {site.address}</p>}
            </div>

            {/* التزاماتنا — ومرساها #commitments يُفتح من زر الرئيسية */}
            <section id="commitments" className="card about-commitments" aria-labelledby="commitments-title">
              <div className="spec-list-hd">
                <h2 id="commitments-title" className="t-disp" style={{ fontSize: 17 }}>
                  التزاماتنا
                </h2>
              </div>
              <ul>
                {COMMITMENTS.map((c) => (
                  <li key={c.text} className="spec-line spec-line-plain">
                    <Icon name={c.icon} size={20} />
                    <span>{c.text}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* ورقة تماس لصور الورشة (1c) — تظهر حين تتوفر صور حقيقية كافية */}
            {showSheet && (
              <section style={{ marginTop: 34 }} aria-labelledby="sheet-title">
                <div className="flex items-baseline justify-between" style={{ marginBottom: 12 }}>
                  <h2 id="sheet-title" className="sec-title">
                    من الورشة
                  </h2>

                </div>
                <div className="contact-sheet">
                  {WORKSHOP_PHOTOS.map((photo) => (
                    <figure key={photo.src} className="duotone">
                      <Image src={photo.src} alt={photo.caption} fill sizes="240px" style={{ objectFit: "cover" }} />

                    </figure>
                  ))}
                </div>
              </section>
            )}

            {/* الفريق — يظهر حين تُضاف الأسماء في src/lib/center-info.ts */}
            {TEAM.length > 0 && (
              <section style={{ marginTop: 34 }} aria-labelledby="team-title">
                <div className="flex items-baseline justify-between">
                  <h2 id="team-title" className="sec-title">
                    الفريق
                  </h2>
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>فريق سعودي في {CENTER.city}</span>
                </div>
                <div className="team">
                  {TEAM.map((member) => (
                    <div key={member.role}>
                      <div className="photo duotone">
                        {member.photo ? (
                          <Image src={member.photo} alt={member.name} width={240} height={264} />
                        ) : (
                          <span className="grid h-full place-items-center" style={{ color: "var(--muted)" }}>
                            <Icon name="shield" size={28} />
                          </span>
                        )}
                      </div>
                      <div className="t-disp" style={{ fontSize: 14.5, marginTop: 8 }}>
                        {member.role}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{member.name}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* ختم «بإدارة سعودية» (1c) */}
            <div className="card stamp">
              <Shield size={46} />
              <div>
                <div className="stamp-title">بإدارة سعودية</div>
                <div className="hint" style={{ marginTop: 4 }}>
                  {site.legal_name}، {site.city}
                </div>
              </div>
            </div>

            <div className="flex gap-2.5" style={{ marginTop: 24 }}>
              <a
                href={buildWhatsAppLink(HELLO_MESSAGE)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-lg"
                style={{ flex: 1 }}
              >
                <Icon name="messageCircle" size={20} />
                تواصل معنا
              </a>
              <a href={`tel:${CENTER.phoneTel}`} className="btn btn-secondary btn-icon" aria-label="اتصال مباشر">
                <Icon name="phone" size={20} />
              </a>
              {CENTER.mapUrl && (
                <a
                  href={CENTER.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-icon"
                  aria-label="الموقع على الخريطة"
                >
                  <Icon name="mapPin" size={20} />
                </a>
              )}
            </div>
            <Link href="/booking" className="btn btn-secondary btn-lg btn-block" style={{ marginTop: 10 }}>
              <Icon name="calendarCheck" size={20} />
              احجز موعد
            </Link>

            <FaqSection items={faq} className="faq-sec" moreHref="/support#faq" />
          </div>
        </main>
      </PageTransition>
      <TabBar />
    </>
  );
}
