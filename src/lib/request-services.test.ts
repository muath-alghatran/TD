import { describe, expect, it } from "vitest";
import type { RequestKind } from "@/lib/db/types";
import {
  OTHER_SERVICE_KEY,
  parseBookingPrefill,
  problemValid,
  requestProblem,
  requestServices,
  type RequestServiceRow,
  selectionToRequest,
  shortServiceTitle,
} from "./request-services";

const svc = (slug: string | null, label: string, sort = 1): RequestServiceRow => ({ service_slug: slug, label, sort });
const OTHER = svc(null, "أخرى");

const CATALOG = [
  { slug: "alignment", name: "ميزان أذرعة بالكمبيوتر" },
  { slug: "battery", name: "بطارية" },
  { slug: "alternator-starter", name: "دينمو وسلف" },
  { slug: "keys", name: "مفاتيح وبرمجة" },
];
const SLUGS = CATALOG.map((s) => s.slug);

describe("العنوان المختصر", () => {
  it("خدمة واحدة باسمها", () => {
    expect(shortServiceTitle([svc("battery", "بطارية")])).toBe("بطارية");
  });

  it("خدمتان باسميهما", () => {
    expect(shortServiceTitle([svc("battery", "بطارية"), svc("alternator-starter", "دينمو وسلف")])).toBe("بطارية ودينمو وسلف");
  });

  it("ثلاث فأكثر: الأولى وعدد الباقي بأرقام لاتينية", () => {
    const three = [svc("battery", "بطارية"), svc("alignment", "ميزان أذرعة بالكمبيوتر"), svc("keys", "مفاتيح وبرمجة")];
    expect(shortServiceTitle(three)).toBe("بطارية و2 غيرها");
    expect(shortServiceTitle([...three, svc("alternator-starter", "دينمو وسلف")])).toBe("بطارية و3 غيرها");
  });

  it("«أخرى» تُكتب «خدمة أخرى»: وحدها، ومع خدمة، وتُعدّ خدمة في العدد", () => {
    expect(shortServiceTitle([OTHER])).toBe("خدمة أخرى");
    expect(shortServiceTitle([svc("battery", "بطارية"), OTHER])).toBe("بطارية وخدمة أخرى");
    expect(shortServiceTitle([OTHER, svc("battery", "بطارية")])).toBe("خدمة أخرى وبطارية");
    expect(shortServiceTitle([svc("battery", "بطارية"), svc("alignment", "ميزان"), OTHER])).toBe("بطارية و2 غيرها");
    expect(shortServiceTitle([OTHER, svc("battery", "بطارية"), svc("alignment", "ميزان")])).toBe("خدمة أخرى و2 غيرها");
  });

  it("بلا خدمات: نص فارغ", () => {
    expect(shortServiceTitle([])).toBe("");
  });
});

describe("قراءة خدمات الطلب", () => {
  it("طلب حجز محفوظ قبل التحديث بلا services: خدمة واحدة من المفتاح والاسم", () => {
    expect(requestServices({ service_key: "battery", service_label: "بطارية" })).toEqual([{ service_slug: "battery", label: "بطارية", sort: 1 }]);
    expect(requestProblem({})).toBeNull();
  });

  it("كل نوع غير الحجز يُقرأ خدمة واحدة", () => {
    const rows: { kind: RequestKind; service_key: string; service_label: string }[] = [
      { kind: "keys", service_key: "toyota-hilux-an110-remote", service_label: "طقم مفاتيح عادي" },
      { kind: "part", service_key: "alternator", service_label: "دينمو" },
      { kind: "tasfiya", service_key: "accord-2013-2017", service_label: "تصفية كهرباء أكورد 2013-2017" },
      { kind: "tow", service_key: "tow", service_label: "طلب سطحة" },
    ];
    for (const row of rows) {
      expect(requestServices(row), row.kind).toEqual([{ service_slug: row.service_key, label: row.service_label, sort: 1 }]);
    }
  });

  it("القائمة الفارغة أو التالفة تُقرأ كالطلب الأقدم", () => {
    expect(requestServices({ service_key: "battery", service_label: "بطارية", services: [] })).toHaveLength(1);
    expect(requestServices({ service_key: "battery", service_label: "بطارية", services: "x" as unknown as RequestServiceRow[] })).toEqual([
      { service_slug: "battery", label: "بطارية", sort: 1 },
    ]);
  });

  it("طلب بخدماته: بترتيب sort", () => {
    const services = [svc(null, "أخرى", 2), svc("battery", "بطارية", 1)];
    expect(requestServices({ service_key: "battery", service_label: "بطارية وخدمة أخرى", services }).map((s) => s.label)).toEqual(["بطارية", "أخرى"]);
  });

  it("المشكلة: النص بلا فراغات الطرفين، والفارغ null", () => {
    expect(requestProblem({ problem_text: "  صوت طقطقة  " })).toBe("صوت طقطقة");
    expect(requestProblem({ problem_text: "   " })).toBeNull();
    expect(requestProblem({ problem_text: null })).toBeNull();
  });
});

describe("اختيار العميل بشكل أعمدة الطلب", () => {
  it("الترتيب ترتيب الاختيار، والمفتاح أول خدمة، والعنوان المختصر", () => {
    const out = selectionToRequest(["battery", "alignment"], CATALOG, "نص لا يُحفظ")!;
    expect(out.service_key).toBe("battery");
    expect(out.service_label).toBe("بطارية وميزان أذرعة بالكمبيوتر");
    expect(out.services).toEqual([
      { service_slug: "battery", label: "بطارية", sort: 1 },
      { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر", sort: 2 },
    ]);
    expect(out.problem_text).toBeNull();
  });

  it("«أخرى» وحدها: المفتاح other والاسم «أخرى» والمشكلة محفوظة", () => {
    const out = selectionToRequest([OTHER_SERVICE_KEY], CATALOG, "  صوت من تحت السيارة  ")!;
    expect(out.service_key).toBe("other");
    expect(out.service_label).toBe("خدمة أخرى");
    expect(out.services).toEqual([{ service_slug: null, label: "أخرى", sort: 1 }]);
    expect(out.problem_text).toBe("صوت من تحت السيارة");
  });

  it("«أخرى» مع خدمات: المفتاح أول اختيار", () => {
    expect(selectionToRequest(["keys", OTHER_SERVICE_KEY], CATALOG, "مشكلة ثانية")!.service_key).toBe("keys");
    const first = selectionToRequest([OTHER_SERVICE_KEY, "keys", "battery"], CATALOG, "مشكلة ثانية")!;
    expect(first.service_key).toBe("other");
    expect(first.service_label).toBe("خدمة أخرى و2 غيرها");
    expect(first.services.map((s) => s.sort)).toEqual([1, 2, 3]);
  });

  it("المجهول والمكرر يُهملان، وبلا اختيار null", () => {
    expect(selectionToRequest(["nope", "battery", "battery"], CATALOG, "")!.services).toHaveLength(1);
    expect(selectionToRequest([], CATALOG, "")).toBeNull();
    expect(selectionToRequest(["nope"], CATALOG, "")).toBeNull();
  });

  it("حدّا المشكلة: 5 إلى 300 بعد حذف الفراغات", () => {
    expect(problemValid("abcd")).toBe(false);
    expect(problemValid("  abcd  ")).toBe(false);
    expect(problemValid("abcde")).toBe(true);
    expect(problemValid("ا".repeat(300))).toBe(true);
    expect(problemValid("ا".repeat(301))).toBe(false);
  });
});

describe("الرابط المسبق ‎?service=‎ و‎?note=‎", () => {
  it("خدمة واحدة كما هو اليوم، والملاحظة للملاحظات", () => {
    expect(parseBookingPrefill({ service: "alignment", note: "السيارة تسحب يمين" }, SLUGS)).toEqual({
      services: ["alignment"],
      problem: "",
      notes: "السيارة تسحب يمين",
    });
  });

  it("تكرار ‎service‎: بترتيب الرابط، والمكرر مرة، والمجهول يُهمل", () => {
    expect(parseBookingPrefill({ service: ["battery", "alignment"] }, SLUGS).services).toEqual(["battery", "alignment"]);
    expect(parseBookingPrefill({ service: ["battery", "x", "battery", "keys"] }, SLUGS).services).toEqual(["battery", "keys"]);
  });

  it("‎service=other‎ يختار «أخرى» والملاحظة تملأ خانة المشكلة لا الملاحظات", () => {
    expect(parseBookingPrefill({ service: "other", note: "صوت غريب" }, SLUGS)).toEqual({ services: ["other"], problem: "صوت غريب", notes: "" });
    expect(parseBookingPrefill({ service: ["battery", "other"], note: "صوت غريب" }, SLUGS)).toEqual({
      services: ["battery", "other"],
      problem: "صوت غريب",
      notes: "",
    });
  });

  it("بلا شيء، أو بخدمة مجهولة: لا اختيار، والملاحظة تبقى للملاحظات", () => {
    expect(parseBookingPrefill({}, SLUGS)).toEqual({ services: [], problem: "", notes: "" });
    expect(parseBookingPrefill({ service: "nope", note: "نص" }, SLUGS)).toEqual({ services: [], problem: "", notes: "نص" });
    expect(parseBookingPrefill({ note: ["أول", "ثاني"] }, SLUGS).notes).toBe("أول");
  });

  it("المشكلة تُقص على 300 حرف", () => {
    expect(parseBookingPrefill({ service: "other", note: "ا".repeat(400) }, SLUGS).problem).toHaveLength(300);
  });
});
