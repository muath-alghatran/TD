/**
 * قواعد السلة: مفتاح البند بالقطعة والجودة والسيارة، والإضافة والكمية والحذف، والدمج عند الدخول بالأكبر
 * من الكميتين (إعادته لا تضاعف شيئاً)، والحدود (20 للكمية و50 للبنود).
 */
import { describe, expect, it } from "vitest";
import {
  CART_MAX_LINES,
  CART_MAX_QUANTITY,
  addCartItem,
  cartLineKey,
  cartQuantity,
  cartTitle,
  clampQuantity,
  mergeCarts,
  normalizeCart,
  orderVehicle,
  piecesWord,
  removeCartItem,
  removeCartKeys,
  sameCart,
  setCartQuantity,
  toCartItem,
  vehicleKey,
  type CartItem,
  type CartLine,
} from "./cart";

const CAMRY = { vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70", label: "تويوتا كامري 2017-2024" };
const LC = { vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" };

function part(item_ref: string, quantity = 1, vehicle: CartItem["vehicle"] = CAMRY, grade: string | null = "agency"): CartItem {
  return { item_type: "part", item_ref, grade, quantity, vehicle };
}

describe("مفتاح البند", () => {
  it("القطعة والجودة والسيارة: الجيل أولاً، ثم الموديل، ثم الاسم المكتوب", () => {
    expect(cartLineKey(part("alternator"))).toBe("part|alternator|agency|g:toyota-camry-xv70");
    expect(cartLineKey(part("alternator", 1, CAMRY, "first"))).not.toBe(cartLineKey(part("alternator")));
    expect(cartLineKey(part("alternator", 1, LC))).not.toBe(cartLineKey(part("alternator")));
    expect(vehicleKey({ vehicle_slug: "mazda-cx5", generation_id: null, label: "مازدا CX-5 2021" })).toBe("v:mazda-cx5:مازدا CX-5 2021");
    expect(vehicleKey({ vehicle_slug: null, generation_id: null, label: "  بيجو   3008 " })).toBe("t:بيجو 3008");
    expect(vehicleKey(null)).toBe("");
  });

  it("الكمية بين 1 و20", () => {
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(3.7)).toBe(3);
    expect(clampQuantity(99)).toBe(CART_MAX_QUANTITY);
    expect(clampQuantity(Number.NaN)).toBe(1);
  });
});

describe("الإضافة والتعديل والحذف", () => {
  it("إضافة البند نفسه تزيد كميته، وسيارة ثانية بند جديد", () => {
    let items: CartLine[] = [];
    items = addCartItem(items, { ...part("headlamp"), name: "شمعة أمامية" }).items;
    items = addCartItem(items, part("headlamp", 2)).items;
    items = addCartItem(items, part("headlamp", 1, LC)).items;
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ item_ref: "headlamp", quantity: 3, name: "شمعة أمامية" });
    expect(items[1].vehicle).toEqual(LC);
    expect(cartQuantity(items)).toBe(4);
  });

  it("الكمية لا تتجاوز 20 مهما أُضيف", () => {
    const one = addCartItem([part("coil", 15)], part("coil", 15)).items;
    expect(one[0].quantity).toBe(20);
    expect(setCartQuantity(one, cartLineKey(part("coil")), 0)[0].quantity).toBe(1);
  });

  it("السلة الممتلئة (50 بنداً) لا تقبل بنداً جديداً", () => {
    const full = Array.from({ length: CART_MAX_LINES }, (_, i) => part(`p${i}`));
    const res = addCartItem(full, part("extra"));
    expect(res).toMatchObject({ added: false, full: true });
    expect(res.items).toHaveLength(CART_MAX_LINES);
    // البند الموجود يُقبل وتزيد كميته
    expect(addCartItem(full, part("p3")).added).toBe(true);
  });

  it("الحذف بالمفتاح، وحذف ما أُرسل في طلب فقط", () => {
    const items = [part("a"), part("b"), part("c")];
    expect(removeCartItem(items, cartLineKey(part("b"))).map((i) => i.item_ref)).toEqual(["a", "c"]);
    expect(removeCartKeys(items, [cartLineKey(part("a")), cartLineKey(part("c"))]).map((i) => i.item_ref)).toEqual(["b"]);
  });
});

describe("التوحيد والدمج", () => {
  it("المكرر يُجمع في أول ظهوره، والسيارة الفارغة null، وما زاد عن 50 يُترك", () => {
    const merged = normalizeCart([part("a", 2), part("b"), part("a", 3), part("c", 1, { vehicle_slug: null, generation_id: null, label: "  " })]);
    expect(merged.map((i) => [i.item_ref, i.quantity])).toEqual([
      ["a", 5],
      ["b", 1],
      ["c", 1],
    ]);
    expect(merged[2].vehicle).toBeNull();
    expect(normalizeCart(Array.from({ length: 60 }, (_, i) => part(`p${i}`)))).toHaveLength(CART_MAX_LINES);
  });

  it("دمج سلة الضيف بسلة الحساب: الحساب أولاً، والبند المشترك بالأكبر، والجديد بعده", () => {
    const account = [part("alternator", 1), part("headlamp", 2)];
    const guest = [part("headlamp", 1), part("battery", 1), part("alternator", 3)];
    const merged = mergeCarts(account, guest);
    expect(merged.map((i) => [i.item_ref, i.quantity])).toEqual([
      ["alternator", 3],
      ["headlamp", 2],
      ["battery", 1],
    ]);
    // إعادة الدمج (رد ضائع ثم محاولة ثانية) لا تضاعف الكميات
    expect(mergeCarts(merged, guest)).toEqual(merged);
    // بنود الدمج بشكل carts.items فقط
    expect(mergeCarts([], [{ ...part("coil"), name: "كويلات" } as CartLine])[0]).toEqual(part("coil"));
  });

  it("الدمج لا يتجاوز 50 بنداً", () => {
    const account = Array.from({ length: 45 }, (_, i) => part(`a${i}`));
    const guest = Array.from({ length: 10 }, (_, i) => part(`g${i}`));
    expect(mergeCarts(account, guest)).toHaveLength(CART_MAX_LINES);
  });

  it("المقارنة والتحويل لشكل الجدول", () => {
    expect(sameCart([part("a"), part("b", 2)], [part("a"), part("b", 2)])).toBe(true);
    expect(sameCart([part("a")], [part("a", 2)])).toBe(false);
    expect(toCartItem({ ...part("a", 40), name: "x" } as CartLine)).toEqual(part("a", 20));
  });
});

describe("نصوص السلة", () => {
  it("عدد القطع وعنوان الطلب المختصر", () => {
    expect([1, 2, 3, 10, 11].map(piecesWord)).toEqual(["قطعة واحدة", "قطعتان", "3 قطع", "10 قطع", "11 قطعة"]);
    expect(cartTitle(["دينمو"])).toBe("دينمو");
    expect(cartTitle(["دينمو", "شمعة أمامية"])).toBe("دينمو وشمعة أمامية");
    expect(cartTitle(["دينمو", "شمعة أمامية", "بطارية"])).toBe("دينمو وقطعتين ثانيتين");
    expect(cartTitle(["دينمو", "a", "b", "c"])).toBe("دينمو و3 قطع ثانية");
    expect(cartTitle([])).toBe("طلب قطع");
  });

  it("سيارة الطلب: أول سيارة في البنود", () => {
    expect(orderVehicle([part("a", 1, null), part("b", 1, LC)])).toEqual(LC);
    expect(orderVehicle([part("a", 1, null)])).toBeNull();
  });
});
