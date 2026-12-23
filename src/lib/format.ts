/** أدوات تنسيق منقولة من docs/prototype-parts.html (num/ar/dayWord، الأسطر 686-688). */

/* الأرقام في الموقع كله لاتينية (0-9): الأسعار والسنوات والتواريخ والعدّاد (برومت v2.0، القسم 2). */

/** «٢٠٢٢» → «2022» — لما يكتبه العميل بلوحة مفاتيح عربية (الإدخال فقط؛ العرض لاتيني دائماً) */
export function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function formatPrice(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** مدى سنوات الموديل: «2008-2015» */
export function formatYearRange(from: number, to: number): string {
  return `${from}-${to}`;
}

/**
 * اسم السيارة من الماركة والموديل: «تويوتا كامري». إذا بدأ اسم الموديل بالماركة نفسها
 * («مازدا 6» من «مازدا») يُكتب الموديل وحده، فلا يطلع «مازدا مازدا 6».
 * كل موضع يعرض الماركة والموديل معاً يمر من هنا.
 */
export function vehicleName(make: string, model: string): string {
  const brand = make.trim();
  const name = model.trim();
  if (!brand || !name) return brand || name;
  return name === brand || name.startsWith(`${brand} `) ? name : `${brand} ${name}`;
}

/** عدد أنواع القطع سرداً: «نوع واحد»، «نوعان»، «9 أنواع»، «42 نوعاً» */
export function typesWord(n: number): string {
  if (n === 1) return "نوع واحد";
  if (n === 2) return "نوعان";
  if (n <= 10) return `${n} أنواع`;
  return `${n} نوعاً`;
}

/** مدى الوعد سرداً: «3-4 أيام»، أو «يومين» حين يتساوى الحدّان */
export function dayRangeWord(min: number, max: number): string {
  if (min >= max) return dayWord(max);
  return `${min}-${max} أيام`;
}

export function dayWord(days: number): string {
  if (days === 1) return "يوم واحد";
  if (days === 2) return "يومين";
  return `${days} أيام`;
}

/*── تواريخ وأوقات «تتبع الطلب» ──
   التقويم ميلادي صراحةً (ar-SA يفترض الهجري)، والأرقام لاتينية (nu-latn) كباقي الموقع.
   التاريخ نوعان، ولكل نوع دواله (القرار 382):
   - لحظة محفوظة (وقت الإرسال، وتغيّر الحالة، والإصدار): تُعرض بتوقيت المركز SITE_TIME_ZONE أياً كان توقيت
     الخادم أو الجهاز، فيكتب الخادم (UTC على Vercel) والمتصفح النص نفسه. دوالها formatClock
     وformatShortDate وformatFullDate.
   - يوم تقويم (خانة في تقويم الحجز، يبنيه new Date(y, m, d) بتوقيت من بناه): يُعرض بالتوقيت الذي بُني
     به. دواله formatDayDate وformatWeekday وformatDayNumber، ولا تُعطى لحظة محفوظة. */

/** توقيت المركز: به تُعرض كل لحظة محفوظة */
export const SITE_TIME_ZONE = "Asia/Riyadh";

const LOCALE = "ar-SA-u-ca-gregory-nu-latn";

const DAY_DATE = new Intl.DateTimeFormat(LOCALE, { weekday: "long", day: "numeric", month: "long" });
const WEEKDAY = new Intl.DateTimeFormat(LOCALE, { weekday: "long" });
const DAY_NUMBER = new Intl.DateTimeFormat(LOCALE, { day: "numeric" });

const SHORT_DATE = new Intl.DateTimeFormat(LOCALE, { timeZone: SITE_TIME_ZONE, day: "numeric", month: "long" });
const FULL_DATE = new Intl.DateTimeFormat(LOCALE, { timeZone: SITE_TIME_ZONE, day: "numeric", month: "long", year: "numeric" });
const CLOCK_24 = new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** «1 أكتوبر 2026» — تاريخ لحظة محفوظة بالسنة، بتوقيت المركز (الوثيقة) */
export function formatFullDate(date: Date): string {
  return FULL_DATE.format(date);
}

/** «الأحد 12 أكتوبر» — يوم تقويم */
export function formatDayDate(date: Date): string {
  return DAY_DATE.format(date);
}

/** «12 أكتوبر» — تاريخ لحظة محفوظة، بتوقيت المركز */
export function formatShortDate(date: Date): string {
  return SHORT_DATE.format(date);
}

/** «الأحد» — يوم تقويم */
export function formatWeekday(date: Date): string {
  return WEEKDAY.format(date);
}

/** رقم اليوم من الشهر: «12» — يوم تقويم */
export function formatDayNumber(date: Date): string {
  return DAY_NUMBER.format(date);
}

/** «12 شهراً»، «6 أشهر» — لمدة الضمان */
export function monthsWord(months: number): string {
  if (months === 1) return "شهر واحد";
  if (months === 2) return "شهران";
  if (months <= 10) return `${months} أشهر`;
  return `${months} شهراً`;
}

/** «09:05» + «ص» — ساعة لحظة محفوظة بتوقيت المركز، بنظام 12 وأرقام لاتينية */
export function formatClock(date: Date): { time: string; period: "ص" | "م" } {
  const [hour = "00", minute = "00"] = CLOCK_24.format(date).split(":");
  const h24 = Number(hour);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { time: `${String(h12).padStart(2, "0")}:${minute}`, period: h24 < 12 ? "ص" : "م" };
}

const HOURS = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** ساعات العمل سرداً: «ساعة»، «ساعتان»، «1.5 ساعة» */
export function formatHours(hours: number): string {
  if (Number.isInteger(hours)) return hourWord(hours);
  return `${HOURS.format(hours)} ساعة`;
}

function hourWord(hours: number): string {
  if (hours === 1) return "ساعة";
  if (hours === 2) return "ساعتان";
  if (hours <= 10) return `${hours} ساعات`;
  return `${hours} ساعة`;
}

/** المتبقي كرقم لاتيني ووحدة — للخلية الكبيرة: {value: "2", unit: "يوم"} */
export function remainingParts(ms: number): { value: string; unit: string } {
  if (ms <= 0) return { value: "0", unit: "ساعة" };
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return { value: String(days), unit: days >= 3 && days <= 10 ? "أيام" : "يوم" };
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 1) return { value: String(hours), unit: hours >= 3 && hours <= 10 ? "ساعات" : "ساعة" };
  return { value: String(Math.max(1, Math.floor(ms / 60_000))), unit: "دقيقة" };
}
