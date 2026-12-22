"use server";
/**
 * Server Actions مسارات الطلب التي تبقى بصفحاتها (برومت v3.0 §4.3): الحجز والتصفية والمفاتيح والسطحة
 * تُكتب في القاعدة عبر submit_order، وملخص طلبات العميل للرئيسية. الترتيب في كل نداء (خطة v3.0 §8):
 * تحقق zod، ثم الجلسة، ثم حد المحاولات للنموذج العام (§4.7)، ثم دالة القاعدة — وهي تعيد حساب السعر
 * وتتحقق من الموعد والسعة والحظر، ونفس معرّف الإرسال يرجع نفس الطلب. الأخطاء نصوص عربية قصيرة.
 */
import { cookies, headers } from "next/headers";
import { ORDERS_HINT_COOKIE, ORDERS_HINT_MAX_AGE } from "@/components/home/orders-hint";
import { getPublicSettings, getTasfiyaOffer, listGrades, listKeySets, listServices } from "@/lib/data";
import { uploadGuestGarage } from "@/lib/db/auth/garage";
import { onVercel } from "@/lib/db/driver";
import { DB_ERROR_TEXT, dbErrorText, toDbError } from "@/lib/db/errors";
import { publicExecutor, sessionExecutor } from "@/lib/db/exec";
import { eq, inList } from "@/lib/db/exec/types";
import { getSession } from "@/lib/db/session";
import { addCalendarDays, riyadhDate } from "@/lib/domain/working-hours";
import type { RequestsRow } from "@/lib/db/types";
import { allowPublicForm, clientIp } from "@/lib/rate-limit";
import { serverRateLimiter } from "@/lib/rate-limit.server";
import { parseGarage } from "@/lib/validation/auth";
import {
  buildSubmitPayload,
  firstRequestIssue,
  submitRequestSchema,
  type ParsedRequest,
  type RequestCatalog,
  type SentRequest,
  type SubmitRequestResult,
} from "@/lib/validation/requests";

/** اسم النموذج في عدّاد المحاولات (public_form: 10 كل 10 دقائق لكل عنوان) */
const RATE_FORM = "request";

/** علامة «عنده طلبات» للرئيسية — تُكتب أو تُحذف فقط حين تتغير، فلا تُعاد الصفحة بلا داعٍ */
async function syncOrdersHint(has: boolean): Promise<void> {
  try {
    const store = await cookies();
    const set = store.get(ORDERS_HINT_COOKIE)?.value === "1";
    if (has && !set) {
      store.set(ORDERS_HINT_COOKIE, "1", { path: "/", sameSite: "lax", secure: onVercel(), httpOnly: false, maxAge: ORDERS_HINT_MAX_AGE });
    } else if (!has && store.has(ORDERS_HINT_COOKIE)) {
      store.delete(ORDERS_HINT_COOKIE);
    }
  } catch {
    // خارج Server Action لا تُكتب الكوكيز: العلامة تُصحَّح في النداء التالي
  }
}

/** ما يلزم من الجداول لنوع الطلب فقط */
async function catalogFor(input: ParsedRequest): Promise<RequestCatalog> {
  const catalog: RequestCatalog = { services: [], offer: null, grades: [], keySet: null, towBands: [] };
  if (input.kind === "booking") {
    catalog.services = (await listServices()).map((s) => ({ slug: s.slug, name: s.name }));
  } else if (input.kind === "tasfiya") {
    const [offer, grades] = await Promise.all([getTasfiyaOffer(input.offer), listGrades()]);
    catalog.offer = offer ? { slug: offer.slug, title: offer.title, year_from: offer.year_from, year_to: offer.year_to } : null;
    catalog.grades = grades.map((g) => ({ key: g.key, name: g.name }));
  } else if (input.kind === "keys" && input.key_set) {
    const set = (await listKeySets()).find((k) => k.id === input.key_set);
    catalog.keySet = set ? { id: set.id, name: set.name, generation_id: set.generation_id } : null;
  } else if (input.kind === "tow" && input.band) {
    catalog.towBands = (await getPublicSettings()).tow_bands.map((b) => ({ key: b.key, label: b.label }));
  }
  return catalog;
}

function sentOf(row: RequestsRow): SentRequest {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    stage: row.stage,
    submitted_at: row.submitted_at,
    paused_ms: Number(row.paused_ms ?? 0),
    awaiting_since: row.awaiting_since,
    awaiting_fields: row.awaiting_fields,
  };
}

/**
 * إرسال طلب حجز أو تصفية أو مفاتيح أو سطحة. العميل لازم يكون داخلاً (الواجهة تفتح الدخول قبل النداء،
 * ورد not_authenticated يعيد فتحه). الطلب يُنشأ «تحت المراجعة» ببنوده وأسعارها من جدول القائد.
 */
export async function submitRequest(input: unknown): Promise<SubmitRequestResult> {
  const parsed = submitRequestSchema.safeParse(input);
  if (!parsed.success) {
    const issue = firstRequestIssue(parsed.error);
    return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
  }
  const data = parsed.data;

  const session = await getSession();
  if (session.kind !== "customer") return { ok: false, error: DB_ERROR_TEXT.not_authenticated, code: "not_authenticated" };

  try {
    const db = await sessionExecutor();
    if (!(await allowPublicForm(serverRateLimiter(), RATE_FORM, clientIp(await headers())))) {
      return { ok: false, error: DB_ERROR_TEXT.rate_limited, code: "rate_limited" };
    }

    const built = buildSubmitPayload(data, await catalogFor(data));
    if (!built.ok) return { ok: false, error: built.error, code: "invalid_entry", field: built.field };

    // سيارة كراجي المختارة تُرفع للحساب بنفس معرّفها (إدراج فقط، ولا تُفشل الطلب)، فيبقى الطلب مربوطاً بها
    const garage = parseGarage(data.garage ?? []);
    if (garage.length > 0) await uploadGuestGarage(db, session.customer.id, garage);

    const row = await db.rpc("submit_order", { payload: built.payload });
    await syncOrdersHint(true);
    return { ok: true, request: sentOf(row) };
  } catch (error) {
    const e = toDbError(error);
    if (e.code !== "22023" && e.code !== "PT429") console.error("[requests] تعذّر إرسال الطلب", e.code, String(e.dbMessage));
    return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
  }
}

/* ───────────── ملخص الطلبات للرئيسية ───────────── */

/** الطلب النشط كما تعرضه بطاقته في الرئيسية */
export interface HomeRequest {
  id: string;
  code: string;
  kind: RequestsRow["kind"];
  stage: RequestsRow["stage"];
  service_key: string;
  service_label: string;
  vehicle_label: string;
  problem_text: string | null;
  services: { service_slug: string | null; label: string; sort: number }[];
  submitted_at: string;
  paused_ms: number;
  awaiting_since: string | null;
  slot_date: string | null;
  slot_time: string | null;
  approved_date: string | null;
  approved_time: string | null;
  fulfillment: RequestsRow["fulfillment"];
}

export interface HomeRequests {
  /** كل طلبات العميل (حتى المكتملة والملغاة): بطاقة «طلباتي» تظهر بطلب واحد على الأقل */
  total: number;
  /** الطلبات القائمة (لم تُسلَّم ولم تُلغَ) */
  activeCount: number;
  /** أحدث طلب قائم بتفاصيله، أو null */
  active: HomeRequest | null;
}

const HOME_COLUMNS = [
  "id",
  "code",
  "kind",
  "stage",
  "service_key",
  "service_label",
  "vehicle_label",
  "problem_text",
  "submitted_at",
  "paused_ms",
  "awaiting_since",
  "slot_date",
  "slot_time",
  "approved_date",
  "approved_time",
  "fulfillment",
] as const;

/**
 * طلبات العميل الداخل للرئيسية بجلسته (RLS: صفوفه فقط)، أو null للزائر. وتصحح علامة «عنده طلبات» على
 * الجهاز. لا ترمي: الرئيسية تبقى كما هي إن تعذّرت القراءة.
 */
export async function myHomeRequests(): Promise<HomeRequests | null> {
  const session = await getSession();
  if (session.kind !== "customer") {
    await syncOrdersHint(false);
    return null;
  }
  try {
    const db = await sessionExecutor();
    const rows = await db.select("requests", {
      columns: HOME_COLUMNS,
      filters: [eq("customer_id", session.customer.id)],
      order: [{ column: "submitted_at", ascending: false }],
      limit: 100,
    });
    const active = rows.filter((r) => r.stage !== "delivered" && r.stage !== "cancelled");
    const first = active[0] ?? null;
    let services: HomeRequest["services"] = [];
    if (first && first.kind === "booking") {
      const rowsOf = await db.select("request_services", {
        columns: ["service_slug", "label", "sort"],
        filters: [inList("request_id", [first.id])],
        order: [{ column: "sort" }],
      });
      services = rowsOf.map((s) => ({ service_slug: s.service_slug, label: s.label, sort: s.sort }));
    }
    await syncOrdersHint(rows.length > 0);
    return {
      total: rows.length,
      activeCount: active.length,
      active: first ? { ...first, paused_ms: Number(first.paused_ms ?? 0), services } : null,
    };
  } catch (error) {
    console.error("[requests] تعذّرت قراءة طلبات الرئيسية", toDbError(error).code);
    return null;
  }
}

/** أعداد الحجوزات القائمة لأيام «المركز الآن» (أقرب موعد بالسعة): نافذة 30 يوماً من اليوم بتوقيت الرياض */
const SLOT_LOAD_DAYS = 30;

/**
 * حمولة المواعيد العامة: أعداد فقط بلا أي بيانات عميل (public_slot_load). تُقرأ من المتصفح بعد
 * الترطيب فتبقى الرئيسية ثابتة؛ إن تعذّرت القراءة ترجع فارغة ويُحسب الموعد بلا سعة.
 */
export async function publicSlotLoad(): Promise<Record<string, Partial<Record<string, number>>>> {
  try {
    const today = riyadhDate(new Date());
    const rows = await publicExecutor().rpc("public_slot_load", { p_from: today, p_to: addCalendarDays(today, SLOT_LOAD_DAYS) });
    const load: Record<string, Partial<Record<string, number>>> = {};
    for (const r of rows) load[`${r.date} ${r.time}`] = { alignment: r.alignment, electrical: r.electrical };
    return load;
  } catch (error) {
    console.error("[requests] تعذّرت قراءة حمولة المواعيد", toDbError(error).code);
    return {};
  }
}
