import { describe, expect, it } from "vitest";
import { isTextEntry, viewportShift, visibleEdgeShift } from "./viewport-shift";

/** آيفون بعرض 390: الارتفاع 844، ولوحة المفاتيح 336 */
const SCREEN = 844;
const KEYBOARD = 336;

describe("viewportShift — القاعدة الافتراضية لحارس نافذة العرض", () => {
  it("القراءات السليمة: الإزاحة صفر", () => {
    expect(viewportShift({ offsetTop: 0, scale: 1, editing: false })).toBe(0);
  });

  it("الحالة العالقة: لوحة المفاتيح نزلت وoffsetTop ما رجع للصفر، فالإزاحة تساويه", () => {
    expect(viewportShift({ offsetTop: 120, scale: 1, editing: false })).toBe(120);
    expect(viewportShift({ offsetTop: 281, scale: 1, editing: false })).toBe(281);
  });

  it("والتركيز في خانة كتابة: صفر، لأن إزاحة النافذة المرئية مع لوحة المفاتيح سليمة", () => {
    expect(viewportShift({ offsetTop: 120, scale: 1, editing: true })).toBe(0);
    expect(viewportShift({ offsetTop: 0, scale: 1, editing: true })).toBe(0);
  });

  it("مع تكبير بالإصبعين: صفر، كبّر أو صغّر", () => {
    expect(viewportShift({ offsetTop: 120, scale: 2, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: 120, scale: 1.02, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: 120, scale: 0.9, editing: false })).toBe(0);
  });

  it("scale يساوي 1 تقريباً: فرق جزء من مئة لا يُعد تكبيراً", () => {
    expect(viewportShift({ offsetTop: 120, scale: 1.004, editing: false })).toBe(120);
    expect(viewportShift({ offsetTop: 120, scale: 0.996, editing: false })).toBe(120);
  });

  it("قراءة ناقصة أو غير رقمية: صفر", () => {
    expect(viewportShift({ offsetTop: Number.NaN, scale: 1, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: undefined, scale: 1, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: null, scale: 1, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: Number.POSITIVE_INFINITY, scale: 1, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: 120, scale: Number.NaN, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: 120, scale: undefined, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: 120, scale: null, editing: false })).toBe(0);
  });

  it("قراءة سالبة (ارتداد التمرير فوق أول الصفحة): صفر", () => {
    expect(viewportShift({ offsetTop: -40, scale: 1, editing: false })).toBe(0);
  });

  it("ضجيج دون نصف بكسل: صفر، ومن نصف بكسل إزاحة", () => {
    expect(viewportShift({ offsetTop: 0.3, scale: 1, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: 0.49, scale: 1, editing: false })).toBe(0);
    expect(viewportShift({ offsetTop: 0.5, scale: 1, editing: false })).toBe(0.5);
  });

  it("تُقرَّب إلى خانتين عشريتين", () => {
    expect(viewportShift({ offsetTop: 290.3333333, scale: 1, editing: false })).toBe(290.33);
    expect(viewportShift({ offsetTop: 119.999, scale: 1, editing: false })).toBe(120);
  });
});

describe("visibleEdgeShift — التثبيت على حافة النافذة المرئية", () => {
  it("القراءات السليمة: صفر", () => {
    expect(visibleEdgeShift({ offsetTop: 0, height: SCREEN, innerHeight: SCREEN })).toBe(0);
  });

  it("الحالة العالقة: تساوي offsetTop", () => {
    expect(visibleEdgeShift({ offsetTop: 120, height: SCREEN, innerHeight: SCREEN })).toBe(120);
  });

  it("ولوحة المفاتيح ظاهرة: سالبة، فيطلع الشريط فوقها", () => {
    expect(visibleEdgeShift({ offsetTop: 0, height: SCREEN - KEYBOARD, innerHeight: SCREEN })).toBe(-KEYBOARD);
    // الصفحة مزاحة داخل النافذة المرئية حتى يظهر الحقل
    expect(visibleEdgeShift({ offsetTop: 200, height: SCREEN - KEYBOARD, innerHeight: SCREEN })).toBe(200 - KEYBOARD);
    // مزاحة لآخرها: أسفل النافذة المرئية هو أسفل الصفحة
    expect(visibleEdgeShift({ offsetTop: KEYBOARD, height: SCREEN - KEYBOARD, innerHeight: SCREEN })).toBe(0);
  });

  it("قراءة ناقصة أو غير رقمية: صفر", () => {
    expect(visibleEdgeShift({ offsetTop: undefined, height: SCREEN, innerHeight: SCREEN })).toBe(0);
    expect(visibleEdgeShift({ offsetTop: 0, height: null, innerHeight: SCREEN })).toBe(0);
    expect(visibleEdgeShift({ offsetTop: 0, height: SCREEN, innerHeight: Number.NaN })).toBe(0);
    expect(visibleEdgeShift({ offsetTop: Number.POSITIVE_INFINITY, height: SCREEN, innerHeight: SCREEN })).toBe(0);
  });

  it("ضجيج دون نصف بكسل: صفر موجب، والباقي يُقرَّب إلى خانتين", () => {
    expect(visibleEdgeShift({ offsetTop: 0, height: 843.7, innerHeight: SCREEN })).toBe(0);
    expect(Object.is(visibleEdgeShift({ offsetTop: 0, height: 843.7, innerHeight: SCREEN }), 0)).toBe(true);
    expect(visibleEdgeShift({ offsetTop: 290.3333333, height: SCREEN, innerHeight: SCREEN })).toBe(290.33);
  });
});

describe("isTextEntry — هل التركيز في خانة كتابة؟", () => {
  it("حقول النص بأنواعها", () => {
    for (const type of ["text", "search", "tel", "url", "email", "password", "number"]) {
      expect(isTextEntry({ tagName: "INPUT", type }), type).toBe(true);
    }
  });

  it("<input> بلا type حقل نصي، والاسم بأي حالة حروف", () => {
    expect(isTextEntry({ tagName: "INPUT" })).toBe(true);
    expect(isTextEntry({ tagName: "input", type: "" })).toBe(true);
    expect(isTextEntry({ tagName: "Input", type: "TEL" })).toBe(true);
  });

  it("textarea وعنصر contenteditable", () => {
    expect(isTextEntry({ tagName: "TEXTAREA", type: "textarea" })).toBe(true);
    expect(isTextEntry({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("الأزرار وخانات الاختيار والراديو والمنزلق والمنتقيات ليست خانات كتابة", () => {
    for (const type of ["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "date", "time", "datetime-local", "month", "week", "image", "hidden"]) {
      expect(isTextEntry({ tagName: "INPUT", type }), type).toBe(false);
    }
    expect(isTextEntry({ tagName: "BUTTON", type: "submit" })).toBe(false);
    expect(isTextEntry({ tagName: "SELECT", type: "select-one" })).toBe(false);
    expect(isTextEntry({ tagName: "A" })).toBe(false);
    expect(isTextEntry({ tagName: "BODY", isContentEditable: false })).toBe(false);
  });

  it("الحقل المعطّل أو المقروء فقط لا يُظهر لوحة المفاتيح", () => {
    expect(isTextEntry({ tagName: "INPUT", type: "text", readOnly: true })).toBe(false);
    expect(isTextEntry({ tagName: "INPUT", type: "text", disabled: true })).toBe(false);
    expect(isTextEntry({ tagName: "TEXTAREA", readOnly: true })).toBe(false);
    expect(isTextEntry({ tagName: "TEXTAREA", disabled: true })).toBe(false);
  });

  it("بلا عنصر: لا", () => {
    expect(isTextEntry(null)).toBe(false);
    expect(isTextEntry(undefined)).toBe(false);
    expect(isTextEntry({})).toBe(false);
  });
});
