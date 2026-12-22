/**
 * خدمات طلب الحجز — دوال صرفة فوق الجدول الفرعي request_services وعمود problem_text (برومت v2.1،
 * القسم 6): قراءة خدمات أي طلب (والطلب الأقدم بلا services يُقرأ خدمة واحدة)، والعنوان المختصر،
 * وتحويل اختيار العميل إلى أعمدة الطلب، وقراءة الروابط المسبقة ‎?service=‎ و‎?note=‎.
 * الشاشات لا تقرأ row.services مباشرة: كلها تمر من requestServices وrequestProblem.
 */

/** خدمة من خدمات الطلب (جدول request_services) */
export interface RequestServiceRow {
  /** slug الخدمة من جدول services، أو null لخيار «أخرى» */
  service_slug: string | null;
  /** الاسم كما اختاره العميل، و«أخرى» لخيار أخرى */
  label: string;
  /** ترتيب الاختيار من 1 */
  sort: number;
}

/** مفتاح خيار «أخرى» في النموذج وفي ‎?service=other‎ وفي service_key حين يكون الأول */
export const OTHER_SERVICE_KEY = "other";
/** اسم الخيار في النموذج وفي عمود label */
export const OTHER_SERVICE_LABEL = "أخرى";
/** «أخرى» داخل العنوان المختصر والوثيقة */
export const OTHER_SERVICE_TITLE = "خدمة أخرى";

/** حدّا خانة «اكتب المشكلة» بعد حذف الفراغات من الطرفين */
export const PROBLEM_MIN = 5;
export const PROBLEM_MAX = 300;

/** ما يكفي لقراءة خدمات طلب: الطلب الكامل، أو مفتاحه واسمه فقط */
export interface ServicesSource {
  service_key: string;
  service_label?: string;
  services?: RequestServiceRow[];
  problem_text?: string | null;
}

/**
 * خدمات الطلب بترتيب اختيارها. الطلب المحفوظ قبل v2.1 وكل طلب غير الحجز (مفاتيح، قطعة، تصفية،
 * سطحة) بلا services: يُقرأ خدمة واحدة من service_key وservice_label.
 */
export function requestServices(row: ServicesSource): RequestServiceRow[] {
  const stored = Array.isArray(row.services) ? row.services.filter((s) => s && typeof s.label === "string" && s.label !== "") : [];
  if (stored.length > 0) return [...stored].sort((a, b) => a.sort - b.sort);
  return [{ service_slug: row.service_key, label: row.service_label ?? "", sort: 1 }];
}

/** المشكلة التي كتبها العميل مع «أخرى»، أو null */
export function requestProblem(row: Pick<ServicesSource, "problem_text">): string | null {
  const text = typeof row.problem_text === "string" ? row.problem_text.trim() : "";
  return text === "" ? null : text;
}

/** هل هذا الصف خيار «أخرى»؟ (بلا slug) */
export function isOtherService(service: Pick<RequestServiceRow, "service_slug">): boolean {
  return service.service_slug === null;
}

/**
 * العنوان المختصر للطلب: خدمة واحدة باسمها، وخدمتان باسميهما «أ وب»، وثلاث فأكثر باسم الأولى
 * وعدد الباقي «أ و2 غيرها». «أخرى» تُكتب فيه «خدمة أخرى» وتُعدّ خدمة.
 */
export function shortServiceTitle(services: readonly Pick<RequestServiceRow, "service_slug" | "label">[]): string {
  const names = services.map((s) => (isOtherService(s) ? OTHER_SERVICE_TITLE : s.label));
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} و${names[1]}`;
  return `${names[0]} و${names.length - 1} غيرها`;
}

/** هل نص المشكلة يكفي؟ من 5 إلى 300 حرف بعد حذف الفراغات من الطرفين */
export function problemValid(text: string): boolean {
  const length = text.trim().length;
  return length >= PROBLEM_MIN && length <= PROBLEM_MAX;
}

export interface ServiceSelection {
  service_key: string;
  service_label: string;
  services: RequestServiceRow[];
  problem_text: string | null;
}

/**
 * اختيار العميل (مفاتيح بترتيب الاختيار، ومنها «other») بشكل أعمدة الطلب: الجدول الفرعي بترتيبه،
 * وservice_key = أول اختيار، وservice_label = العنوان المختصر، والمشكلة مع «أخرى» فقط.
 * المفتاح غير المعروف والمكرر يُهملان. null إذا لم يبقَ اختيار.
 */
export function selectionToRequest(
  picked: readonly string[],
  catalog: readonly { slug: string; name: string }[],
  problem: string,
): ServiceSelection | null {
  const services: RequestServiceRow[] = [];
  const seen = new Set<string>();
  for (const key of picked) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (key === OTHER_SERVICE_KEY) {
      services.push({ service_slug: null, label: OTHER_SERVICE_LABEL, sort: services.length + 1 });
      continue;
    }
    const row = catalog.find((s) => s.slug === key);
    if (row) services.push({ service_slug: row.slug, label: row.name, sort: services.length + 1 });
  }
  if (services.length === 0) return null;
  const hasOther = services.some(isOtherService);
  return {
    service_key: services[0].service_slug ?? OTHER_SERVICE_KEY,
    service_label: shortServiceTitle(services),
    services,
    problem_text: hasOther ? problem.trim().slice(0, PROBLEM_MAX) : null,
  };
}

export interface BookingPrefill {
  /** مفاتيح الخدمات المختارة مسبقاً بترتيب الرابط — ومنها «other» */
  services: string[];
  /** نص خانة «اكتب المشكلة» (مع ‎?service=other‎ فقط) */
  problem: string;
  /** نص الملاحظات (بدون «أخرى»، كما في مسار الأعراض) */
  notes: string;
}

type Param = string | string[] | undefined;

function firstText(value: Param): string {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" ? first : "";
}

/**
 * الرابط المسبق: ‎?service=<slug>‎ مرة أو أكثر (المجهول يُهمل، والمكرر مرة واحدة، والترتيب يبقى)،
 * و‎?service=other‎ يختار «أخرى» فيذهب ‎?note=‎ لخانة المشكلة، وبدونها يذهب للملاحظات.
 */
export function parseBookingPrefill(params: { service?: Param; note?: Param }, knownSlugs: readonly string[]): BookingPrefill {
  const asked = Array.isArray(params.service) ? params.service : typeof params.service === "string" ? [params.service] : [];
  const services: string[] = [];
  for (const slug of asked) {
    if (typeof slug !== "string" || services.includes(slug)) continue;
    if (slug === OTHER_SERVICE_KEY || knownSlugs.includes(slug)) services.push(slug);
  }
  const note = firstText(params.note);
  const other = services.includes(OTHER_SERVICE_KEY);
  return { services, problem: other ? note.slice(0, PROBLEM_MAX) : "", notes: other ? "" : note };
}
