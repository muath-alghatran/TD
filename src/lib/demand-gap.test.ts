import { describe, expect, it } from "vitest";
import { demandGapPayload, demandGapReason } from "./demand-gap";

describe("الطلب المفقود", () => {
  it("يطابق الأسباب النصية على أسباب القاعدة", () => {
    expect(demandGapReason("لا نتيجة قريبة")).toBe("no_result");
    expect(demandGapReason("ما لقيت قطعتي")).toBe("no_result");
    expect(demandGapReason("ترك البحث بلا اختيار")).toBe("other");
    expect(demandGapReason("القطعة غير متوفرة")).toBe("unavailable");
    expect(demandGapReason("أُلغي الطلب")).toBe("removed_item");
    expect(demandGapReason("out_of_scope")).toBe("out_of_scope");
  });

  it("يحذف الحقول الفارغة ويحوّل السنة 0 إلى null", () => {
    const payload = demandGapPayload({ oemNumber: "", partName: "كلتش", make: "", model: "", year: 0, cityName: "", searchText: " كلتش كامري ", reason: "no_result" });
    expect(payload).toMatchObject({ reason: "no_result", part_name: "كلتش", year: null, search_text: "كلتش كامري" });
    expect(payload.oem_number).toBeUndefined();
  });
});
