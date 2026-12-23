/**
 * قواعد السلة (برومت v3.0 §4.3، والقرار 7): بنود قطع بسيارتها وجودتها وكميتها، تُحفظ للضيف على جهازه
 * ثم في جدول carts بعد الدخول. دوال صافية آمنة لمكوّنات العميل (بلا server-only ولا قاعدة)، ويستعملها
 * الخادم أيضاً قبل الكتابة في carts وقبل submit_order.
 *
 * - البند الواحد = نوع القطعة + الجودة + السيارة (الجيل، أو الموديل، أو الاسم المكتوب). إضافة البند
 *   نفسه تزيد كميته، وسيارتان مختلفتان بنفس القطعة بندان.
 * - الكمية من 1 إلى 20، والسلة 50 بنداً على الأكثر (نفس حدود submit_order وقيد carts.items).
 * - دمج سلة الضيف مع سلة الحساب عند الدخول بالأكبر من الكميتين للبند نفسه، لا بالمجموع: إعادة الدمج
 *   (رد ضائع ثم محاولة ثانية) لا تضاعف الكميات.
 */
import type { CartItem, ItemVehicle } from "../types";

export type { CartItem, ItemVehicle } from "../types";

/** أقصى بنود السلة (قيد carts.items وحد submit_order) */
export const CART_MAX_LINES = 50;
/** أقصى كمية للبند (حد submit_order) */
export const CART_MAX_QUANTITY = 20;

/** بند السلة على الجهاز: البند نفسه، ومعه اسم القطعة والجودة كما ظهرا عند الإضافة (للعرض قبل رد الخادم) */
export interface CartLine extends CartItem {
  name?: string;
  grade_name?: string;
}

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

/** هوية السيارة في البند: الجيل، ثم الموديل، ثم الاسم المكتوب */
export function vehicleKey(vehicle: ItemVehicle | null | undefined): string {
  if (!vehicle) return "";
  if (vehicle.generation_id) return `g:${vehicle.generation_id}`;
  if (vehicle.vehicle_slug) return `v:${vehicle.vehicle_slug}:${clean(vehicle.label)}`;
  const label = clean(vehicle.label);
  return label ? `t:${label}` : "";
}

/** مفتاح البند الثابت: القطعة والجودة والسيارة */
export function cartLineKey(item: Pick<CartItem, "item_type" | "item_ref" | "grade" | "vehicle">): string {
  return [item.item_type, item.item_ref, item.grade ?? "", vehicleKey(item.vehicle)].join("|");
}

/** كمية صحيحة بين 1 و20 */
export function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(CART_MAX_QUANTITY, Math.max(1, Math.floor(quantity)));
}

function sameVehicle(vehicle: ItemVehicle | null | undefined): ItemVehicle | null {
  if (!vehicle) return null;
  const label = clean(vehicle.label);
  if (!label && !vehicle.vehicle_slug && !vehicle.generation_id) return null;
  return { vehicle_slug: vehicle.vehicle_slug || null, generation_id: vehicle.generation_id || null, label };
}

/** البند كما يُحفظ في carts.items ويُرسل لـ submit_order: بلا حقول العرض */
export function toCartItem(line: CartItem): CartItem {
  return {
    item_type: line.item_type,
    item_ref: line.item_ref,
    grade: line.grade ?? null,
    quantity: clampQuantity(line.quantity),
    vehicle: sameVehicle(line.vehicle),
  };
}

/**
 * سلة موحدة: البند المكرر يُجمع في أول ظهور له (الكميتان تُجمعان حتى 20)، والكمية تُضبط، وما زاد عن
 * 50 بنداً يُترك. يحفظ الحقول الإضافية (الاسم والجودة) لأول ظهور.
 */
export function normalizeCart<T extends CartItem>(items: readonly T[]): T[] {
  const out: T[] = [];
  const index = new Map<string, number>();
  for (const item of items) {
    if (!item || !item.item_ref) continue;
    const key = cartLineKey(item);
    const at = index.get(key);
    if (at !== undefined) {
      out[at] = { ...out[at], quantity: clampQuantity(out[at].quantity + clampQuantity(item.quantity)) };
      continue;
    }
    if (out.length >= CART_MAX_LINES) continue;
    index.set(key, out.length);
    out.push({ ...item, grade: item.grade ?? null, vehicle: sameVehicle(item.vehicle), quantity: clampQuantity(item.quantity) });
  }
  return out;
}

export type AddResult<T extends CartItem> = { items: T[]; added: boolean; full: boolean };

/** يضيف بنداً: البند الموجود تزيد كميته (حتى 20)، والجديد في آخر السلة ما لم تمتلئ */
export function addCartItem<T extends CartItem>(items: readonly T[], line: T): AddResult<T> {
  const key = cartLineKey(line);
  const at = items.findIndex((i) => cartLineKey(i) === key);
  if (at >= 0) {
    const next = [...items];
    next[at] = { ...next[at], ...line, quantity: clampQuantity(items[at].quantity + clampQuantity(line.quantity)) };
    return { items: next, added: true, full: false };
  }
  if (items.length >= CART_MAX_LINES) return { items: [...items], added: false, full: true };
  return { items: [...items, { ...line, grade: line.grade ?? null, vehicle: sameVehicle(line.vehicle), quantity: clampQuantity(line.quantity) }], added: true, full: false };
}

/** كمية بند بمفتاحه (بين 1 و20) */
export function setCartQuantity<T extends CartItem>(items: readonly T[], key: string, quantity: number): T[] {
  return items.map((i) => (cartLineKey(i) === key ? { ...i, quantity: clampQuantity(quantity) } : i));
}

/** يحذف بنداً بمفتاحه */
export function removeCartItem<T extends CartItem>(items: readonly T[], key: string): T[] {
  return items.filter((i) => cartLineKey(i) !== key);
}

/** يحذف البنود التي أُرسلت في طلب (بمفاتيحها)، ويبقى غيرها في السلة */
export function removeCartKeys<T extends CartItem>(items: readonly T[], keys: Iterable<string>): T[] {
  const drop = new Set(keys);
  return items.filter((i) => !drop.has(cartLineKey(i)));
}

/**
 * سلة الحساب بعد الدخول: بنود الحساب بترتيبها، ثم بنود الضيف الجديدة. البند الموجود في الاثنين يأخذ
 * الكمية الأكبر (إعادة الدمج لا تضاعف شيئاً)، والسلة لا تتجاوز 50 بنداً.
 */
export function mergeCarts(account: readonly CartItem[], guest: readonly CartItem[]): CartItem[] {
  const out = normalizeCart(account.map(toCartItem));
  const index = new Map(out.map((item, i) => [cartLineKey(item), i]));
  for (const raw of normalizeCart(guest.map(toCartItem))) {
    const key = cartLineKey(raw);
    const at = index.get(key);
    if (at !== undefined) {
      out[at] = { ...out[at], quantity: Math.max(out[at].quantity, raw.quantity) };
      continue;
    }
    if (out.length >= CART_MAX_LINES) break;
    index.set(key, out.length);
    out.push(raw);
  }
  return out;
}

const STORED_REF = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const STORED_GRADE = /^[a-z_]{1,20}$/;

function storedText(value: unknown, max: number): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

/**
 * سلة مقروءة من تخزين الجهاز، بلا مكتبة تحقق: عدّاد السلة يُحمَّل في كل صفحة فلا يحمل zod معه. البند غير
 * الصالح يُترك، والمكرر يُجمع، والاسم والجودة المعروضان يبقيان. والخادم يعيد التحقق بمخططه (parseCartItems).
 */
export function sanitizeCartLines(input: unknown): CartLine[] {
  if (!Array.isArray(input)) return [];
  const out: CartLine[] = [];
  for (const raw of input.slice(0, CART_MAX_LINES * 2)) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (r.item_type !== "part" || typeof r.item_ref !== "string" || !STORED_REF.test(r.item_ref)) continue;
    if (typeof r.grade !== "string" || !STORED_GRADE.test(r.grade)) continue;
    if (typeof r.quantity !== "number" || !Number.isFinite(r.quantity) || r.quantity < 1) continue;
    const v = r.vehicle && typeof r.vehicle === "object" ? (r.vehicle as Record<string, unknown>) : null;
    const name = storedText(r.name, 120);
    const gradeName = storedText(r.grade_name, 40);
    out.push({
      item_type: "part",
      item_ref: r.item_ref,
      grade: r.grade,
      quantity: clampQuantity(r.quantity),
      vehicle: v ? sameVehicle({ vehicle_slug: storedText(v.vehicle_slug, 80), generation_id: storedText(v.generation_id, 80), label: storedText(v.label, 120) ?? "" }) : null,
      ...(name ? { name } : {}),
      ...(gradeName ? { grade_name: gradeName } : {}),
    });
  }
  return normalizeCart(out);
}

/** عدد القطع في السلة (مجموع الكميات) — رقم أيقونة السلة */
export function cartQuantity(items: readonly Pick<CartItem, "quantity">[]): number {
  return items.reduce((sum, i) => sum + clampQuantity(i.quantity), 0);
}

/** هل السلتان بنفس البنود والكميات والترتيب؟ */
export function sameCart(a: readonly CartItem[], b: readonly CartItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, i) => cartLineKey(item) === cartLineKey(b[i]) && clampQuantity(item.quantity) === clampQuantity(b[i].quantity));
}

/** سيارة الطلب: سيارة البنود إن كانت واحدة، وإلا سيارة أول بند */
export function orderVehicle(items: readonly CartItem[]): ItemVehicle | null {
  const vehicles = items.map((i) => sameVehicle(i.vehicle)).filter((v): v is ItemVehicle => v !== null);
  return vehicles[0] ?? null;
}

/** مدى الوعد بأيام العمل من الدفع (القرار 10: أيام التجهيز والتوصيل أيام عمل) */
export interface PromiseRange {
  min: number;
  max: number;
}

/** مدى يغطي كل المصادر: أصغر الأدنى وأكبر الأعلى، أو null بلا أيام معروفة */
export function coverRange(ranges: readonly { min: number | null; max: number | null }[]): PromiseRange | null {
  const mins = ranges.map((r) => r.min).filter((n): n is number => n !== null && Number.isFinite(n));
  const maxs = ranges.map((r) => r.max ?? r.min).filter((n): n is number => n !== null && Number.isFinite(n));
  if (mins.length === 0 || maxs.length === 0) return null;
  const min = Math.max(0, Math.min(...mins));
  return { min, max: Math.max(min, ...maxs) };
}

/** «2-5 أيام عمل»، «يومَي عمل»، «يوم عمل واحد» */
export function workDaysText(range: PromiseRange): string {
  if (range.min >= range.max) {
    if (range.max <= 1) return "يوم عمل واحد";
    if (range.max === 2) return "يومَي عمل";
    return `${range.max} أيام عمل`;
  }
  return `${range.min}-${range.max} أيام عمل`;
}

/** «قطعة واحدة»، «قطعتان»، «3 قطع»، «11 قطعة» — لعدّاد السلة وأسماء الأزرار */
export function piecesWord(count: number): string {
  if (count === 1) return "قطعة واحدة";
  if (count === 2) return "قطعتان";
  if (count >= 3 && count <= 10) return `${count} قطع`;
  return `${count} قطعة`;
}

/**
 * عنوان الطلب المختصر (requests.service_label) من أسماء القطع: «دينمو»، «دينمو وشمعة أمامية»،
 * «دينمو وقطعتين ثانيتين»، «دينمو و3 قطع ثانية».
 */
export function cartTitle(names: readonly string[]): string {
  const list = names.map(clean).filter(Boolean);
  if (list.length === 0) return "طلب قطع";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} و${list[1]}`;
  const rest = list.length - 1;
  if (rest === 2) return `${list[0]} وقطعتين ثانيتين`;
  return `${list[0]} و${rest} ${rest <= 10 ? "قطع ثانية" : "قطعة ثانية"}`;
}
