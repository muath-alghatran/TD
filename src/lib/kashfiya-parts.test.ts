import { beforeAll, describe, expect, it } from "vitest";
import { getDocumentContext, type DocumentContext } from "@/lib/data/documents";
import { kashfiyaParts } from "./kashfiya-parts";

let context: DocumentContext;
beforeAll(async () => {
  context = await getDocumentContext();
});

describe("أجزاء الكشفية حسب خدمات الطلب", () => {
  it("فحص وتبديل عضلات السيارة من تخصص الميزان: كشفية الميزان", () => {
    for (const key of ["suspension-check", "suspension-replace"]) {
      expect(kashfiyaParts({ kind: "booking", service_key: key }, context), key).toEqual({ electrical: false, alignment: true });
    }
  });

  it("حجز كهرباء: قراءات الكهرباء وحدها", () => {
    expect(kashfiyaParts({ kind: "booking", service_key: "battery" }, context)).toEqual({ electrical: true, alignment: false });
  });

  it("حجز بأكثر من خدمة: كلا الجزأين إذا اجتمع الكهرباء والميزان، و«أخرى» لا تضيف شيئاً", () => {
    const request = {
      kind: "booking" as const,
      service_key: "battery",
      services: [
        { service_slug: "battery", label: "بطارية", sort: 1 },
        { service_slug: "alignment", label: "ميزان أذرعة بالكمبيوتر", sort: 2 },
        { service_slug: null, label: "أخرى", sort: 3 },
      ],
    };
    expect(kashfiyaParts(request, context)).toEqual({ electrical: true, alignment: true });
  });

  it("حجز بخدمتين من تخصص واحد: جزء واحد من الكشفية", () => {
    const request = {
      kind: "booking" as const,
      service_key: "battery",
      services: [
        { service_slug: "battery", label: "بطارية", sort: 1 },
        { service_slug: "suspension-check", label: "فحص عضلات السيارة", sort: 2 },
      ],
    };
    expect(kashfiyaParts(request, context)).toEqual({ electrical: true, alignment: true });
    expect(kashfiyaParts({ ...request, services: [request.services[0]] }, context)).toEqual({ electrical: true, alignment: false });
  });

  it("«أخرى» وحدها: بلا كشفية", () => {
    const request = { kind: "booking" as const, service_key: "other", services: [{ service_slug: null, label: "أخرى", sort: 1 }] };
    expect(kashfiyaParts(request, context)).toEqual({ electrical: false, alignment: false });
  });

  it("المفاتيح والتصفية كهرباء، والسطحة بلا كشفية", () => {
    expect(kashfiyaParts({ kind: "keys", service_key: "k" }, context)).toEqual({ electrical: true, alignment: false });
    expect(kashfiyaParts({ kind: "tasfiya", service_key: "t" }, context)).toEqual({ electrical: true, alignment: false });
    expect(kashfiyaParts({ kind: "tow", service_key: "tow" }, context)).toEqual({ electrical: false, alignment: false });
  });

  it("قطعة من عضلات السيارة: كشفية الميزان، وقطعة ميكانيكا عامة: بلا كشفية", () => {
    const chassis = Object.entries(context.partTypes).find(([, t]) => t.system === "chassis")![0];
    const mechanics = Object.entries(context.partTypes).find(([, t]) => t.system === "mechanics")![0];
    expect(kashfiyaParts({ kind: "part", service_key: chassis }, context)).toEqual({ electrical: false, alignment: true });
    expect(kashfiyaParts({ kind: "part", service_key: mechanics }, context)).toEqual({ electrical: false, alignment: false });
  });
});
