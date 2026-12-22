"use client";

/**
 * سلة العميل في المتصفح (برومت v3.0 §4.3، والقرار 7): مخزن واحد يقرؤه عدّاد السلة وصفحة القطعة وصفحتا
 * السلة والإتمام. النسخة العاملة دائماً على الجهاز (td-cart)، فالضيف يضيف بلا دخول؛ وبعد الدخول تنضم
 * سلة الجهاز لسلة الحساب (جدول carts) وتبقى النسخة مرآة لها:
 *
 * - owner=null: سلة ضيف. عند الدخول تُدمج في الحساب (المشترك بالكمية الأكبر) ويصير owner معرّف العميل.
 * - owner=العميل: مرآة سلته. كل تعديل يُكتب على الجهاز فوراً (dirty) ثم يُحفظ في الحساب؛ والتعديل الذي لم
 *   يُحفظ (إغلاق سريع أو انقطاع) يُرفع في التحميل التالي قبل أي قراءة، فلا يضيع. وصفحتا السلة والإتمام
 *   تقرآن سلة الحساب من جديد (refreshCart) فيظهر ما أُضيف من جهاز آخر.
 * - الخروج يمسح المرآة من الجهاز (السلة باقية في الحساب).
 *
 * على الخادم وأثناء الترطيب: سلة فارغة غير جاهزة (ready=false)، فلا عدم تطابق؛ والعدّاد شارة فوق الأيقونة
 * لا تحرّك شيئاً حين تظهر. بلا مكتبة تحقق هنا: الملف يُحمَّل في كل صفحة.
 */
import { useEffect, useSyncExternalStore } from "react";
import { useCustomerState, type CustomerState } from "@/components/auth/session-client";
import { saveCart, syncCart } from "@/lib/actions/cart";
import {
  addCartItem,
  cartLineKey,
  cartQuantity,
  removeCartItem,
  removeCartKeys,
  sanitizeCartLines,
  setCartQuantity,
  toCartItem,
  type CartItem,
  type CartLine,
} from "@/lib/db/orders/cart";
import { LOCAL_CHANGE_EVENT, notifyLocalChange } from "@/lib/local-events";

export const CART_STORAGE_KEY = "td-cart";

interface StoredCart {
  /** معرّف العميل صاحب المرآة، أو null لسلة الضيف */
  owner: string | null;
  items: CartLine[];
  /** فيه تعديل لم يُحفظ في الحساب بعد */
  dirty: boolean;
}

export interface CartState {
  /** false على الخادم وأثناء الترطيب */
  ready: boolean;
  items: CartLine[];
  /** مجموع الكميات — رقم عدّاد السلة */
  count: number;
}

const NO_LINES: CartLine[] = [];
const SERVER_STATE: CartState = { ready: false, items: NO_LINES, count: 0 };
const EMPTY_STORED: StoredCart = { owner: null, items: NO_LINES, dirty: false };

function parseStored(raw: string | null): StoredCart {
  if (!raw) return EMPTY_STORED;
  try {
    const value = JSON.parse(raw) as { owner?: unknown; items?: unknown; dirty?: unknown } | null;
    if (!value || typeof value !== "object") return EMPTY_STORED;
    return { owner: typeof value.owner === "string" && value.owner ? value.owner : null, items: sanitizeCartLines(value.items), dirty: value.dirty === true };
  } catch {
    return EMPTY_STORED;
  }
}

let lastRaw: string | null | undefined;
let lastStored: StoredCart = EMPTY_STORED;
let lastState: CartState = { ready: true, items: NO_LINES, count: 0 };
/** نسخة في الذاكرة حين يتعذّر التخزين المحلي (وضع خاص): السلة تعيش مع الصفحة */
let memory: string | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(CART_STORAGE_KEY) ?? memory;
  } catch {
    return memory;
  }
}

function readStored(): StoredCart {
  const raw = readRaw();
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastStored = parseStored(raw);
    lastState = { ready: true, items: lastStored.items, count: cartQuantity(lastStored.items) };
  }
  return lastStored;
}

function writeStored(next: StoredCart): void {
  const raw = next.owner === null && next.items.length === 0 ? null : JSON.stringify(next);
  memory = raw;
  try {
    if (raw === null) window.localStorage.removeItem(CART_STORAGE_KEY);
    else window.localStorage.setItem(CART_STORAGE_KEY, raw);
  } catch {
    // التخزين المحلي غير متاح: تبقى السلة في ذاكرة الصفحة
  }
  notifyLocalChange();
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(LOCAL_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LOCAL_CHANGE_EVENT, onChange);
  };
}

function snapshot(): CartState {
  readStored();
  return lastState;
}

/** السلة على هذا الجهاز: بنودها وعددها — فارغة وغير جاهزة على الخادم وأثناء الترطيب */
export function useCart(): CartState {
  return useSyncExternalStore(subscribe, snapshot, () => SERVER_STATE);
}

/* ───────────── الحفظ في الحساب ───────────── */

/** العميل الذي تُزامن له السلة في هذا التبويب، أو null للضيف */
let customerId: string | null = null;
let syncing: Promise<void> | null = null;
/** تعديلات الجهاز أثناء نداء الدمج: مفتاح البند ← حالته الأخيرة (null = حُذف)، تُطبَّق فوق رد الخادم */
let edits: Map<string, CartLine | null> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> = Promise.resolve();

function toItems(lines: readonly CartLine[]): CartItem[] {
  return lines.map(toCartItem);
}

/** يحفظ المرآة في الحساب (بعد أي نداء جارٍ)، ويمسح علامة «غير محفوظ» إن لم تتغير السلة أثناء الحفظ */
function flushSave(): Promise<void> {
  saving = saving.then(async () => {
    if (syncing) await syncing;
    const current = readStored();
    if (!customerId || current.owner !== customerId || !current.dirty) return;
    const sentRaw = readRaw();
    try {
      const result = await saveCart(toItems(current.items));
      if (result.ok && readRaw() === sentRaw) writeStored({ ...readStored(), dirty: false });
    } catch {
      // انقطاع: العلامة باقية، والتحميل التالي يرفع السلة قبل أي قراءة
    }
  });
  return saving;
}

function scheduleSave(delayMs: number): void {
  if (saveTimer !== undefined) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    void flushSave();
  }, delayMs);
}

/** يطبّق تعديلاً على سلة الجهاز ويجدول حفظه في الحساب إن كان العميل داخلاً */
function mutate(change: (items: CartLine[]) => CartLine[], touched: readonly string[], saveDelayMs: number): CartLine[] {
  const current = readStored();
  const items = change(current.items);
  const mirror = current.owner !== null;
  writeStored({ owner: current.owner, items, dirty: mirror ? true : current.dirty });
  if (edits) for (const key of touched) edits.set(key, items.find((i) => cartLineKey(i) === key) ?? null);
  if (mirror) scheduleSave(saveDelayMs);
  return items;
}

export interface AddToCartResult {
  added: boolean;
  /** السلة ممتلئة (50 بنداً) */
  full: boolean;
  /** كمية البند بعد الإضافة */
  quantity: number;
}

/** «أضف للسلة»: البند نفسه (القطعة والجودة والسيارة) تزيد كميته، وغيره بند جديد */
export function addToCart(line: CartLine): AddToCartResult {
  const key = cartLineKey(line);
  let outcome = { added: false, full: false };
  const items = mutate(
    (current) => {
      const result = addCartItem(current, line);
      outcome = { added: result.added, full: result.full };
      return result.items;
    },
    [key],
    0,
  );
  return { ...outcome, quantity: items.find((i) => cartLineKey(i) === key)?.quantity ?? 0 };
}

/** كمية بند (1 إلى 20) — الحفظ يتأخر قليلاً فضغطات الزيادة المتتالية نداء واحد */
export function setLineQuantity(key: string, quantity: number): void {
  mutate((items) => setCartQuantity(items, key, quantity), [key], 600);
}

export function removeLine(key: string): void {
  mutate((items) => removeCartItem(items, key), [key], 0);
}

/** بعد إرسال الطلب: بنوده تخرج من السلة (الخادم أخرجها من سلة الحساب أيضاً) */
export function removeOrderedLines(keys: readonly string[]): void {
  mutate((items) => removeCartKeys(items, keys), keys, 0);
}

/** يدمج سلة الضيف في الحساب، أو يقرأ سلة الحساب من جديد، ويطبّق فوق الرد ما تغيّر على الجهاز أثناء النداء */
function runSync(id: string, guest: readonly CartLine[]): Promise<void> {
  if (syncing) return syncing;
  edits = new Map();
  syncing = (async () => {
    try {
      const result = await syncCart(toItems(guest));
      if (!result.ok || result.customer_id !== id || customerId !== id) return;
      const pending = edits ?? new Map<string, CartLine | null>();
      let items = sanitizeCartLines(result.items);
      for (const [key, line] of pending) {
        const at = items.findIndex((i) => cartLineKey(i) === key);
        if (!line) items = items.filter((_, i) => i !== at);
        else if (at >= 0) items = items.map((item, i) => (i === at ? line : item));
        else items = [...items, line];
      }
      writeStored({ owner: id, items, dirty: pending.size > 0 });
      if (pending.size > 0) scheduleSave(0);
    } catch {
      // انقطاع: سلة الجهاز كما هي، والمحاولة التالية مع أول تحميل أو فتح للسلة
    } finally {
      edits = null;
      syncing = null;
    }
  })();
  return syncing;
}

/**
 * يتبع جلسة العميل: الدخول يدمج سلة الضيف (أو يرفع ما لم يُحفظ من مرآته)، والخروج يمسح المرآة. المرآة
 * المحفوظة لا تسأل الخادم في كل صفحة: صفحتا السلة والإتمام تحدّثانها بـ refreshCart.
 */
export function followSession(state: CustomerState): void {
  if (!state.ready) return;
  const current = readStored();
  if (!state.user) {
    customerId = null;
    if (current.owner !== null) writeStored(EMPTY_STORED);
    return;
  }
  const id = state.user.id;
  if (customerId === id) return;
  customerId = id;
  if (current.owner === id) {
    if (current.dirty) void flushSave();
    return;
  }
  // سلة ضيف تنضم للحساب. ومرآة حساب آخر بقيت على الجهاز لا تُدمج في هذا الحساب
  void runSync(id, current.owner === null ? current.items : []);
}

/** يقرأ سلة الحساب من جديد (صفحتا السلة والإتمام) بعد رفع ما لم يُحفظ — للضيف لا شيء */
export async function refreshCart(): Promise<void> {
  if (!customerId) return;
  const id = customerId;
  if (saveTimer !== undefined) {
    clearTimeout(saveTimer);
    saveTimer = undefined;
  }
  await flushSave();
  if (customerId !== id) return;
  const current = readStored();
  if (current.owner === id && current.dirty) return;
  await runSync(id, current.owner === null ? current.items : []);
}

/** يُنادى مرة في كل صفحة (من زر السلة): يربط السلة بجلسة العميل */
export function useCartSession(): void {
  const customer = useCustomerState();
  useEffect(() => {
    followSession(customer);
  }, [customer]);
}
