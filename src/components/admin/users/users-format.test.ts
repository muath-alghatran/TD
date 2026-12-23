import { describe, expect, it } from "vitest";
import { DEFAULT_DEADLINE_SETTINGS } from "@/lib/domain/deadlines";
import { ACTION_LABELS, actionLabel, activityCsv, changedFields, changeSummary, csvCell, deviceLabel, CSV_BOM } from "./activity-format";
import { minutesText, summarizePerformance } from "./performance";

describe("سجل النشاط", () => {
  it("أسماء الأفعال بالعربي والمجهول بصيغة قابلة للقراءة", () => {
    expect(actionLabel("price.set")).toBe(ACTION_LABELS["price.set"]);
    expect(actionLabel("cities.update")).toBe("تعديل cities");
    expect(actionLabel("staff.delete")).toBe("حذف موظف");
    expect(actionLabel("weird")).toBe("weird");
  });

  it("قبل وبعد: الحقول المتغيرة فقط بلا updated_at", () => {
    const before = { id: "1", active: true, role: "supervisor", updated_at: "a" };
    const after = { id: "1", active: false, role: "supervisor", updated_at: "b" };
    expect(changedFields(before, after)).toEqual([{ field: "active", before: "نعم", after: "لا" }]);
    expect(changeSummary(before, after)).toBe("active: نعم ← لا");
    expect(changedFields(null, { a: 1 })).toEqual([{ field: "a", before: "—", after: "1" }]);
  });

  it("CSV: BOM، واقتباس، وحماية الصيغ، والوقت بتوقيت الرياض بأرقام لاتينية", () => {
    expect(csvCell('قال "نعم", ثم')).toBe('"قال ""نعم"", ثم"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-HYPERLINK(1)")).toBe("'-HYPERLINK(1)");
    expect(csvCell("-12.5")).toBe("-12.5");
    expect(csvCell(null)).toBe("");
    const csv = activityCsv([
      { at: "2026-12-22T21:30:00Z", actor_name: "أحمد", actor_type: "staff", action: "price.set", entity: "prices", entity_id: "p1", before: { price: 1 }, after: { price: 2 }, ip: null },
    ]);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines).toHaveLength(2);
    // 21:30 UTC = 00:30 اليوم التالي في الرياض
    expect(lines[1].startsWith("2026-12-23,00:30,أحمد,موظف,تعديل سعر,سعر,p1,")).toBe(true);
    expect(/[\u0660-\u0669]/.test(csv)).toBe(false);
  });

  it("وصف الجهاز", () => {
    expect(deviceLabel("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/604.1")).toBe("آيباد · Safari");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36 Edg/120.0")).toBe("ويندوز · Edge");
    expect(deviceLabel(null)).toBe("جهاز غير معروف");
  });
});

describe("أداء المشرفين", () => {
  const row = {
    staff_id: "s1", display_name: "نايف", username: "naif", role: "supervisor" as const, active: true,
    handled: 5, cancelled: 1, discount_requested: 2, discount_decided: 0,
    approvals: [
      // الأحد 2026-12-20 10:00 الرياض: اعتماد بعد ساعتين، ضمن الوعد
      { request_id: "a", submitted_at: "2026-12-20T07:00:00Z", paused_ms: 0, approved_at: "2026-12-20T09:00:00Z" },
      // مرسل الخميس 18:00 الرياض، واعتُمد بعد 3 أيام: متأخر
      { request_id: "b", submitted_at: "2026-12-17T15:00:00Z", paused_ms: 0, approved_at: "2026-12-20T15:00:00Z" },
    ],
  };

  it("المتوسط والالتزام بموعد الرد", () => {
    const [p] = summarizePerformance([row], DEFAULT_DEADLINE_SETTINGS);
    expect(p).toMatchObject({ approvals: 2, on_time: 1, late: 1, on_time_percent: 50, handled: 5, cancelled: 1, discount_requested: 2 });
    expect(p.avg_approval_minutes).toBe(Math.round((120 + 3 * 1440) / 2));
  });

  it("بلا اعتمادات لا متوسط ولا نسبة", () => {
    const [p] = summarizePerformance([{ ...row, approvals: [] }], DEFAULT_DEADLINE_SETTINGS);
    expect(p).toMatchObject({ approvals: 0, avg_approval_minutes: null, on_time_percent: null });
  });

  it("نص المدة", () => {
    expect(minutesText(null)).toBe("—");
    expect(minutesText(45)).toBe("45 دقيقة");
    expect(minutesText(190)).toBe("3 ساعات و10 دقائق");
    expect(minutesText(1500)).toBe("يوم و1 ساعة".replace("1 ساعة", "ساعة"));
  });
});
