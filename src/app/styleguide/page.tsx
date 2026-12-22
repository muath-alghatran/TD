import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";
import { BrandSignature } from "@/components/brand/Brand";
import { KsaPlate } from "@/components/garage/KsaPlate";
import { KeySetArt } from "@/components/keys/KeySetArt";
import { RoadTrack } from "@/components/orders/RoadTrack";
import { CommonRow, SystemTiles } from "@/components/parts/PartsCatalog";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { TopBar } from "@/components/shell/TopBar";
import { ServicePickerSample } from "@/components/styleguide/ServicePickerSample";
import { ActButton } from "@/components/ui/ActButton";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { StatusPill, type PromiseStatus } from "@/components/ui/StatusPill";
import { Tag } from "@/components/ui/Tag";
import { FACADE_PHOTO } from "@/lib/center-info";
import { GenerationLabel } from "@/components/vehicle/VehiclePicker";
import { CENTER } from "@/lib/center-info";
import { KEY_SET_ALSO, KEY_SET_LINE, KEY_SET_NAMES, PRICE_AFTER_CONFIRM, getPartsCatalog, groupServices, listServices } from "@/lib/data";
import type { OrderStage } from "@/components/orders/road-stage";
import "./styleguide.css";

const STATUSES: PromiseStatus[] = ["ok", "wait", "spec"];

/** أدوار الألوان (docs/brief-v1.2.md §3) — القيم في globals.css، وتتبدل مع الوضع */
const SWATCHES = [
  ["--bg", "خلفية الصفحة"],
  ["--card", "البطاقة"],
  ["--tile", "مربع الأيقونة"],
  ["--inset", "الخانة"],
  ["--line", "الحد"],
  ["--fg", "النص"],
  ["--head", "العناوين"],
  ["--muted", "النص الثانوي"],
  ["--ink-accent", "الأزرق الفولاذي"],
  ["--btn-bg", "الزر الأساسي"],
  ["--steel-bg", "البلوك الكحلي"],
  ["--live", "الحالة الحية والتركيز"],
  ["--ok", "نجاح"],
  ["--wait", "يحتاج تأكيد"],
  ["--spec", "طلب خاص"],
] as const;

const RADII = [
  ["--r-sheet", "ورقة الواجهة"],
  ["--r-block", "البلوك الكحلي"],
  ["--r-card", "البطاقة"],
  ["--r-field", "الحقل"],
  ["--r-btn", "الزر"],
  ["--r-tile", "مربع الأيقونة"],
  ["--r-cell", "الخانة"],
] as const;

const ICONS: IconName[] = [
  "zap",
  "calendarCheck",
  "key",
  "truck",
  "warehouse",
  "headset",
  "arrowUpLeft",
  "copy",
  "messageCheck",
  "circleCheck",
  "scrollText",
  "messageCircle",
  "phone",
  "mapPin",
];

const SAMPLE_STAGES: OrderStage[] = [
  { key: "requested", label: "استلمنا طلبك", short: "الطلب", note: "", at: null, state: "done" },
  { key: "confirmed", label: "تأكيد التوفر والسعر", short: "التأكيد", note: "", at: null, state: "done" },
  { key: "paid", label: "موافقتك والدفع", short: "الدفع", note: "", at: null, state: "done" },
  { key: "prep", label: "تجهيز القطعة", short: "التجهيز", note: "", at: null, state: "current" },
  { key: "handover", label: "التركيب في المركز", short: "التركيب", note: "", at: null, state: "next" },
  { key: "delivered", label: "التسليم", short: "التسليم", note: "", at: null, state: "next" },
];

const MOTION = [
  "انتقال الصفحات: تلاشٍ وصعود 10px في 240ms، وشريط التبويبات والشريط العلوي والرأس العلوي ثابتة.",
  "ظهور أقسام الرئيسية مع التمرير مرة واحدة: صعود 12px وتلاشٍ 360ms، وبطاقات الشبكة متتابعة 60ms.",
  "الحالة الحية: نبض النقطة 1.8 ثانية، وسريان الخط المتقطع 0.9 ثانية، وتوهج سلك الصفحة في الليلي.",
  "اللمس: الزر ينضغط 2% في 120ms، والبطاقة الرابط ترتفع 2px عند المرور على الكمبيوتر فقط.",
  "الدخول: حالة نجاح 360ms بعد الكود الصحيح (خضراء في الفاتح، وإضاءة عقدة الصاعقة في الليلي)، واهتزاز خفيف للكود الخطأ.",
  "مع تقليل الحركة يبقى التلاشي فقط، وبدون JavaScript كل المحتوى ظاهر.",
];

/** توقيع العلامة (docs/brief-v2.1.md §5) — المقاسات والفراغات كما في ‎.brand-sig */
const SIGNATURE = [
  "التركيب من اليمين: الدرع، ثم خط رأسي بارتفاع العمود، ثم عمود من سطرين محاذيين لليمين: الكلمة الإنجليزية فوق والاسم العربي تحت.",
  "الدرع زخرفي بلا نص بديل، والكلمة الإنجليزية صورة الشعار الرسمية ونصها البديل Trust Drive.",
  "الاسم العربي عنوان الصفحة الوحيد، بخط العناوين ووزن 700 وارتفاع سطر 1.1.",
  "الفراغات: 14 بين الدرع والخط، و14 بين الخط والعمود، و8 بين السطرين، و14 بين الصف والشارة تحته.",
  "الخط الرأسي 1px بلون النص بشفافية 28%.",
  "تحت عرض 340 ينزل العمود تحت الدرع بلا خط.",
  "عند فتح الصفحة مرة واحدة: الدرع بتلاشٍ وتكبير من 0.96 خلال 240ms، ثم السطران بتلاشٍ وصعود 8px بفارق 60ms. مع تقليل الحركة تلاشٍ فقط، وبدون JavaScript كل شيء ظاهر.",
];

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 44 }}>
      <h2 className="sec-title" style={{ marginBottom: note ? 4 : 14 }}>
        {title}
      </h2>
      {note && (
        <p className="hint" style={{ marginBottom: 14 }}>
          {note}
        </p>
      )}
      {children}
    </section>
  );
}

/** أداة تطويرية لمراجعة نظام التصميم — لا تُفهرس */
export const metadata: Metadata = pageMetadata({
  title: "دليل التصميم",
  description: "دليل نظام التصميم في موقع ترست درايف، أداة تطوير داخلية.",
  noindex: true,
});

async function StyleguideContent() {
  const [catalog, services] = await Promise.all([getPartsCatalog(), listServices()]);
  return (
    <main id="main" className="mx-auto max-w-[900px] px-5 py-10">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
        <h1 style={{ fontSize: "var(--h1-size)", lineHeight: "var(--h1-lh)", fontWeight: 700 }}>دليل التصميم</h1>
        {/* تحت 1024 زر الوضع في الشريط العلوي، فلا يتكرر هنا */}
        <span className="contents max-lg:hidden">
          <ThemeToggle />
        </span>
      </div>
      <p className="lead-note" style={{ marginBottom: 36 }}>
        نظام الجولة 2: الاتجاه «أ» للوضع الفاتح و«ب» للوضع الليلي. في الفاتح بطاقات بيضاء بزوايا ناعمة وبلوك كحلي للحدث
        المهم، وفي الليلي أرضية كحلية غامقة وبطاقات بحد وكهرماني للحالة الحية. بدّل الوضع من الزر جنب العنوان وشوف
        نفس المكونات. الرموز في{" "}
        <span dir="ltr" translate="no">
          globals.css
        </span>
        ، والمراجع في{" "}
        <span dir="ltr" translate="no">
          docs/design/round2/
        </span>
        .
      </p>

      <Section title="الألوان" note="كل لون دور، والمكوّن يقرأ الدور لا القيمة. الوضع الليلي يبدّل القيم فقط.">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {SWATCHES.map(([token, label]) => (
            <div key={token}>
              <div style={{ height: 56, background: `var(${token})`, border: "1px solid var(--line)", borderRadius: "var(--r-cell)" }} />
              <div className="t-code" style={{ marginTop: 6 }}>
                {token}
              </div>
              <div style={{ fontSize: 12.5 }}>{label}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="الخط" note="عناوين العربي Readex Pro في الفاتح (وChanga في الليلي)، والنص IBM Plex Sans Arabic، والأرقام Barlow Condensed.">
        <div className="card" style={{ padding: 18, display: "grid", gap: 14 }}>
          <div>
            <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "var(--h1-size)", lineHeight: "var(--h1-lh)", color: "var(--head)" }}>
              ميزان وكهرباء سيارات في حائل
            </div>
            <div className="hint">عنوان الصفحة</div>
          </div>
          <div>
            <div className="sec-title">ماذا تحتاج اليوم؟</div>
            <div className="hint">عنوان القسم</div>
          </div>
          <div>
            <div style={{ fontSize: 16, lineHeight: "24px", fontWeight: 600, color: "var(--head)" }}>متجر المفاتيح</div>
            <div className="hint">عنوان البطاقة بخط النص</div>
          </div>
          <div>
            <p style={{ fontSize: 15, lineHeight: "26px" }}>نفحص السيارة ونرسل لك السعر مفصّلاً قبل أي عمل، ولا نبدأ إلا بموافقتك.</p>
            <div className="hint">نص الجسم</div>
          </div>
          <div>
            <div style={{ fontFamily: "var(--font-num)", fontWeight: 600, fontSize: "var(--cd-size)", lineHeight: 1, color: "var(--head)" }} translate="no">
              09:42:18
            </div>
            <div className="hint">الأرقام الكبيرة: العدّاد والسعر</div>
          </div>
        </div>
      </Section>

      <Section title="الزوايا">
        <div className="flex flex-wrap gap-3">
          {RADII.map(([token, label]) => (
            <div key={token} style={{ width: 104 }}>
              <div style={{ height: 64, background: "var(--card)", border: "1px solid var(--line-strong)", borderRadius: `var(${token})` }} />
              <div className="t-code" style={{ marginTop: 6 }}>
                {token}
              </div>
              <div style={{ fontSize: 12.5 }}>{label}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="البطاقة ومربع الأيقونة والخانة">
        <div className="card" style={{ padding: 14, display: "grid", gap: 12, maxWidth: 380 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="tile-ic">
              <Icon name="mapPin" size={22} strokeWidth={1.75} />
            </span>
            <div>
              <div style={{ fontSize: 16, lineHeight: "24px", fontWeight: 600, color: "var(--head)" }}>زرنا في المركز</div>
              <div className="hint">كل الأيام عدا الجمعة</div>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <span className="cell" style={{ padding: "7px 10px", textAlign: "center", fontSize: 13 }}>
              9:00 ص – 12:00 م
            </span>
            <span className="cell" style={{ padding: "7px 10px", textAlign: "center", fontSize: 13 }}>
              4:00 م – 7:30 م
            </span>
          </div>
        </div>
      </Section>

      <Section
        title="الشريط العلوي"
        note="ثابت أعلى كل شاشات الجوال والآيباد بارتفاع 56، ومن 1024 الرأس العلوي مكانه. الشعار يمين وزرّا الوضع والحساب يسار، وسهم الرجوع معه في الصفحات الداخلية. هذي نسخ عرض ساكنة داخل إطارها."
      >
        <div className="topbar-demos">
          <figure className="topbar-demo">
            <figcaption>الشكل الثابت: خلفية الصفحة وخط خفيف تحته</figcaption>
            <div className="topbar-demo-frame">
              <TopBar demo="fixed" />
            </div>
          </figure>
          <figure className="topbar-demo">
            <figcaption>مع سهم الرجوع في الصفحات الداخلية</figcaption>
            <div className="topbar-demo-frame">
              <TopBar demo="fixed" back="/styleguide" />
            </div>
          </figure>
          <figure className="topbar-demo">
            <figcaption>فوق صورة الرئيسية: شفاف، ويتحول للشكل الثابت حين تصله ورقة العنوان</figcaption>
            <div className="topbar-demo-frame is-photo">
              <Image src={FACADE_PHOTO} alt="" fill sizes="420px" className="topbar-demo-photo" />
              <TopBar demo="over" />
            </div>
          </figure>
        </div>
        <p className="hint topbar-demo-note">
          الليلي: نفس الشريط ونفس الـDOM والفرق رموز فقط. بدّل الوضع من زر الشريط وشوف الحالات الثلاث: الكلمة الفاتحة مكان
          الداكنة، وفوق الصورة بلا حبة والزرّان بحد فاتح.
        </p>
      </Section>

      <Section title="الأزرار" note="الزر يقول وش يصير بالضبط. زر أساسي واحد في الشاشة.">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary btn-lg">
            أرسل الطلب
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </button>
          <button type="button" className="btn btn-primary">
            أضف سيارتك
          </button>
          <button type="button" className="btn btn-secondary">
            عرض طلباتي
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </button>
          <button type="button" className="btn btn-ghost">
            تراجع
          </button>
          <button type="button" className="btn btn-secondary btn-icon" aria-label="اتصال مباشر">
            <Icon name="phone" size={20} />
          </button>
          <button type="button" className="btn btn-primary" disabled>
            غير متاح
          </button>
        </div>
      </Section>

      <Section title="الشارات والوسوم">
        <div className="flex flex-wrap items-center gap-3">
          <span className="live-badge">
            <span className="live-dot" aria-hidden="true" />
            تحت المراجعة
          </span>
          <span className="live-badge is-still">
            <span className="live-dot" aria-hidden="true" />
            تم التسليم
          </span>
          <span className="tag tag-accent">{PRICE_AFTER_CONFIRM}</span>
          <span className="tag tag-outline">
            <Icon name="badgeCheck" size={13} />
            بإدارة سعودية
          </span>
          <span className="tag tag-neutral">وكالة</span>
          <span className="tag tag-dashed">نموذج</span>
        </div>
        <div className="flex flex-wrap gap-3" style={{ marginTop: 12 }}>
          {STATUSES.map((s) => (
            <StatusPill key={s} status={s} />
          ))}
          <Tag oe>وكالة</Tag>
          <Tag>درجة أولى</Tag>
        </div>
      </Section>

      <Section title="الحقول وبطاقات الاختيار" note="ارتفاع 54، وخط 16، والتركيز بحد --live وهالة. المختار بحد 2px وخلفية مربع الأيقونة.">
        <div style={{ display: "grid", gap: 14, maxWidth: 380 }}>
          <div>
            <label className="label" htmlFor="sg-name">
              الاسم
            </label>
            <input id="sg-name" name="sg-name" className="input" placeholder="مثل: سعد" autoComplete="off" />
            <p className="hint">نخاطبك فيه في رسالة التأكيد.</p>
          </div>
          <div>
            <label className="label" htmlFor="sg-year">
              السنة
            </label>
            <select id="sg-year" name="sg-year" autoComplete="off" defaultValue="">
              <option value="">اختر السنة</option>
              <option value="2018">2018</option>
            </select>
          </div>
          <fieldset className="choice-set choice-cards">
            <legend className="label">نوع المفتاح</legend>
            <div className="choice-row">
              <label className="choice-opt">
                <input type="radio" className="sr-only" name="sg-key" value="smart" defaultChecked />
                <span className="choice-face">
                  <span className="choice-label">بصمة</span> <span className="choice-hint">مفتاح ذكي</span>
                </span>
              </label>
              <label className="choice-opt">
                <input type="radio" className="sr-only" name="sg-key" value="remote" />
                <span className="choice-face">
                  <span className="choice-label">عادي</span> <span className="choice-hint">مفتاح بريموت</span>
                </span>
              </label>
            </div>
          </fieldset>
          <fieldset className="choice-set choice-seg">
            <legend className="label">الجودة</legend>
            <div className="choice-row">
              <label className="choice-opt">
                <input type="radio" className="sr-only" name="sg-grade" value="oem" defaultChecked />
                <span className="choice-face">
                  <span className="choice-label">وكالة</span>
                </span>
              </label>
              <label className="choice-opt">
                <input type="radio" className="sr-only" name="sg-grade" value="first" />
                <span className="choice-face">
                  <span className="choice-label">درجة أولى</span>
                </span>
              </label>
            </div>
          </fieldset>
        </div>
      </Section>

      <Section
        title="الحجز: أكثر من خدمة و«أخرى»"
        note="بطاقات الخدمات خانات اختيار حقيقية: كل بطاقة محطة Tab، والمسافة تختار وتلغي، ومربع العلامة يبيّن المختار بغير اللون. سطر «اخترت» شرائح بترتيب الاختيار، ولكل شريحة زر حذف بهدف 44 اسمه «احذف» مع اسم الخدمة، وبعد الحذف ينتقل التركيز للشريحة المجاورة. «أخرى» تفتح تحتها خانة «اكتب المشكلة» الإلزامية (5 إلى 300 حرف). «السعر بعد التأكيد» مرة واحدة تحت العنوان."
      >
        <div className="sg-svc-pick">
          <ServicePickerSample groups={groupServices(services)} priceLine={PRICE_AFTER_CONFIRM} initial={["battery", "alignment", "other"]} />
        </div>
      </Section>

      <Section
        title="البلوك الكحلي: الطلب النشط"
        note="شارة الحالة الحية، والعدّاد والطلب «تحت المراجعة» فقط، والمسار مولّد من عدد المراحل: خط مستقيم بدرع في الفاتح، ودائرة مطبوعة بصاعقة في الليلي."
      >
        <div className="steel block run" style={{ maxWidth: 380 }}>
          <div className="run-top">
            <span className="live-badge">
              <span className="live-dot" aria-hidden="true" />
              تحت المراجعة
            </span>
            <span className="run-code" translate="no">
              TD-00000
            </span>
          </div>
          <div className="cell cd">
            <div className="cd-row">
              <div className="cd-say">
                <span className="cd-say-main">الرد على واتساب</span> <span className="cd-say-sub">خلال 12 ساعة كحد أقصى</span>
              </div>
              <div className="cd-clock">
                <span className="cd-digits" translate="no">
                  09:42:18
                </span>{" "}
                <span className="cd-left">باقي على الرد</span>
              </div>
            </div>
            <div className="cd-bar" aria-hidden="true">
              <i style={{ width: "19%" }} />
            </div>
          </div>
          <RoadTrack stages={SAMPLE_STAGES} currentIndex={3} delivered={false} live />
          <div className="run-foot">
            <span className="run-others">نموذج للعرض</span>
            <button type="button" className="btn btn-primary run-go">
              تابع طلبك
              <Icon name="chevronLeft" size={18} strokeWidth={2} />
            </button>
          </div>
        </div>
      </Section>

      <Section title="خانات كود التحقق" note="العدد من طول الكود. في الليلي يمر خلفها خط دائرة يتلوّن كهرمانياً مع كل رقم.">
        {/* نفس تركيب OtpInput: الغلاف يحمل خط الدائرة الزخرفي الذي يظهر في الليلي */}
        <div className="otp-wrap" dir="ltr" style={{ "--n": 2, "--len": 4, maxWidth: 342 } as CSSProperties}>
          <span className="otp-wire" aria-hidden="true" />
          <span className="otp-wire otp-wire-on" aria-hidden="true" />
          <span className="otp-node otp-node-start" aria-hidden="true" />
          <span className="otp-node otp-node-end" aria-hidden="true">
            <Icon name="zap" size={14} />
          </span>
          <div className="otp" dir="ltr" role="group" aria-label="نموذج خانات الكود" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
            <input className="otp-cell is-filled" name="sg-code-1" aria-label="الرقم الأول" defaultValue="0" readOnly inputMode="numeric" autoComplete="off" />
            <input className="otp-cell is-filled" name="sg-code-2" aria-label="الرقم الثاني" defaultValue="0" readOnly inputMode="numeric" autoComplete="off" />
            <input className="otp-cell" name="sg-code-3" aria-label="الرقم الثالث" defaultValue="" readOnly inputMode="numeric" autoComplete="off" />
            <input className="otp-cell" name="sg-code-4" aria-label="الرقم الرابع" defaultValue="" readOnly inputMode="numeric" autoComplete="off" />
          </div>
        </div>
      </Section>

      <Section title="اللوحة السعودية">
        <KsaPlate plate="ر ن ح 4729" />
      </Section>

      {/* توقيع العلامة (docs/brief-v2.1.md §5) */}
      <Section
        title="توقيع العلامة"
        note="في واجهة «عن TD» فقط، وهو اللمسة الجريئة الوحيدة فيها. على حقل غامق في الوضعين، فتُستعمل النسخة الفاتحة من الكلمة فيهما."
      >
        <div className="sg-sig">
          <div className="steel block sg-sig-box" role="group" aria-label="التوقيع بمقاس الجوال والآيباد" tabIndex={0}>
            <BrandSignature title={CENTER.nameAr} size="sm" />
            <p className="hint sg-sig-cap">الجوال والآيباد: الدرع 72، والكلمة 18، والاسم من 36 إلى 44.</p>
          </div>
          <div className="steel block sg-sig-box" role="group" aria-label="التوقيع بمقاس الكمبيوتر" tabIndex={0}>
            <BrandSignature title={CENTER.nameAr} size="lg" />
            <p className="hint sg-sig-cap">من 1024: الدرع 96، والكلمة 24، والاسم 56.</p>
          </div>
        </div>
        <ul className="card sg-sig-notes">
          {SIGNATURE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Section>

      <Section title="الأيقونات" note="من Icon.tsx فقط، بخط 1.75 داخل مربع الأيقونة.">
        <div className="flex flex-wrap gap-3">
          {ICONS.map((name) => (
            <span key={name} className="tile-ic" title={name}>
              <Icon name={name} size={22} strokeWidth={1.75} label={name} />
            </span>
          ))}
        </div>
      </Section>

      <Section title="الحركة">
        <ul className="card" style={{ padding: "6px 18px", listStyle: "none" }}>
          {MOTION.map((line, i) => (
            <li key={line} style={{ padding: "10px 0", borderTop: i ? "1px solid var(--line)" : undefined, fontSize: 14.5, lineHeight: "24px" }}>
              {line}
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="المتاجر: سيارتك ثم القطعة أو الطقم"
        note="منتقي السيارة واحد في القطع والمفاتيح والحجز والسطحة وكراجي: أزرار كبيرة بلا قوائم منسدلة، وبعد الاختيار شريحة بزر «تغيير». الأنظمة بلاطات (شبكة في الفاتح وصفوف في الليلي بالرمز --sys-cols)، والجودتان وأطقم المفاتيح بطاقات اختيار."
      >
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 18 }}>
          <div style={{ display: "grid", gap: 12, maxWidth: 380 }}>
            <div className="card vchip">
              <span className="tile-ic">
                <Icon name="car" size={22} strokeWidth={1.75} />
              </span>
              <div className="vchip-text">
                <div className="vchip-label">تويوتا كامري 2017-2024</div>
                <div className="vchip-hint">التوافق مع سيارتك يتأكد في رسالة التأكيد</div>
              </div>
              <button type="button" className="chg" aria-label="تغيير السيارة: تويوتا كامري 2017-2024">
                تغيير
              </button>
            </div>
            <div className="card vpanel">
              <div className="vpick">
                <p className="vpick-title">اختر الجيل</p>
                <div className="vbtn-grid" role="group" aria-label="نموذج أزرار الجيل">
                  {["حتى 2011", "2011-2017", "2017-2024", "من 2024"].map((label) => (
                    <button key={label} type="button" className="vbtn vbtn-num" aria-pressed={label === "2017-2024"}>
                      <GenerationLabel label={label} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <SystemTiles systems={catalog.systems} selected="chassis" />
          {/* في صفحة القطع يمتد الصف لحافتَي الشاشة بهامش الصفحة؛ هنا يبقى داخل عمود الدليل */}
          <div style={{ "--gutter": "0px" } as CSSProperties}>
            <CommonRow types={catalog.types} />
          </div>

          <fieldset className="choice-set kset-set" style={{ maxWidth: 380 }}>
            <legend className="label">طقم المفاتيح</legend>
            <div className="kset-grid">
              {(["smart", "remote"] as const).map((type) => (
                <div key={type} className="kset-cell">
                  <label className="choice-opt kset-opt">
                    <input type="radio" className="sr-only" name="sg-kset" value={type} defaultChecked={type === "smart"} />
                    <span className="choice-face kset">
                      <span className="kset-media">
                        <KeySetArt type={type} />
                        <span className="kset-cap" aria-hidden="true">
                          صورة توضيحية
                        </span>
                      </span>
                      <span className="kset-text">
                        <span className="kset-name">{KEY_SET_NAMES[type]}</span>
                        <span className="kset-also">{KEY_SET_ALSO[type]}</span>
                        <span className="kset-line">{KEY_SET_LINE}</span>
                        <span className="kset-price">{PRICE_AFTER_CONFIRM}</span>
                      </span>
                    </span>
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
        </div>
      </Section>

      <Section title="مخطط السيارة" note="رسم لكل نوع هيكل بمقياس واحد، خمس طبقات وعشر نقاط، في صفحة القطع بهيكل سيارة العميل. الرسم زخرفي، والأزرار تحته هي عناصر التحكم.">
        <Link href="/styleguide/diagram" className="sec-link">
          افتح دليل المخطط الحي بهياكله العشرة
          <Icon name="chevronLeft" size={15} />
        </Link>
      </Section>

      <Section title="حارس نافذة العرض" note="الأشرطة الثابتة (السفلي، وشريط الإجراء، والعلوي) تقرأ الرمز ‎--vv-shift‎ الذي يكتبه ViewportGuard حين تعلق نافذة Safari المرئية بعد نزول لوحة المفاتيح. بدون JavaScript لا يُكتب الرمز والأشرطة كما هي.">
        <Link href="/styleguide/viewport" className="sec-link">
          افتح صفحة فحص نافذة العرض على الآيفون
          <Icon name="chevronLeft" size={15} />
        </Link>
      </Section>

      <Section title="مكونات لوحة التحكم السابقة" note="لطلبات القطع السابقة وصفحات اللوحة.">
        <div style={{ display: "grid", gap: 14 }}>
          <Sheet>
            <p style={{ fontSize: 14.5, color: "var(--text-2)" }}>بطاقة بحشوة أوسع لمسار القطع السابق وصفحات اللوحة.</p>
          </Sheet>
          <div className="flex max-w-xs flex-col gap-3">
            <ActButton variant="primary">إتمام الطلب والدفع</ActButton>
            <ActButton variant="secondary">تجربة من البداية</ActButton>
          </div>
        </div>
      </Section>
    </main>
  );
}

/** الشريط العلوي قبل محتوى الدليل، أخاً لـmain مثل كل الصفحات */
export default function StyleguidePage() {
  return (
    <>
      <TopBar />
      <StyleguideContent />
    </>
  );
}
