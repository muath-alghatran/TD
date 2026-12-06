import { describe, expect, it } from "vitest";
import { DASH_LIGHTS } from "@/data/dash-lights";
import { SERVICES } from "@/data/services";
import { SYMPTOMS } from "@/data/symptoms";
import {
  DASH_LIGHT_COLORS,
  SYMPTOM_URGENCY_LINES,
  dashLightHref,
  dashLightNote,
  getSymptom,
  groupSymptoms,
  listDashLights,
  listServices,
  listSymptoms,
  symptomBookingHref,
} from "./index";

describe("«وش تحس في سيارتك؟» — الأعراض ولمبات الطبلون", () => {
  it("12 عرَضاً و8 لمبات، بأرقام فريدة وترتيب ثابت", async () => {
    const [symptoms, lights] = await Promise.all([listSymptoms(), listDashLights()]);
    expect(symptoms).toHaveLength(12);
    expect(lights).toHaveLength(8);
    expect(new Set(symptoms.map((s) => s.id)).size).toBe(12);
    expect(new Set(lights.map((l) => l.id)).size).toBe(8);
    expect(symptoms.map((s) => s.sort)).toEqual([...symptoms.map((s) => s.sort)].sort((a, b) => a - b));
    expect(lights.map((l) => l.name)).toEqual(["البطارية", "المكينة", "الحرارة", "الزيت", "الفرامل", "ABS", "الوسادة الهوائية", "ضغط الكفرات"]);
  });

  it("مجموعتان بالترتيب: الميزان وعضلات السيارة ثم الكهرباء، وفي كل واحدة 6", async () => {
    const groups = groupSymptoms(await listSymptoms());
    expect(groups.map((g) => g.name)).toEqual(["الميزان وعضلات السيارة", "الكهرباء"]);
    expect(groups.map((g) => g.key)).toEqual(["alignment", "electrical"]);
    expect(groups.map((g) => g.symptoms.length)).toEqual([6, 6]);
    expect(groups[0].symptoms[0].text).toBe("السيارة تسحب يمين أو يسار");
    expect(groups[1].symptoms[0].text).toBe("السيارة ما تشتغل أو تشتغل بصعوبة");
  });

  it("كل خدمة مقترحة موجودة في جدول الخدمات ومنشورة ومن تخصص العرَض", async () => {
    const published = new Map((await listServices()).map((s) => [s.slug, s]));
    for (const symptom of SYMPTOMS) {
      const service = published.get(symptom.service_slug);
      expect(service, symptom.id).toBeDefined();
      expect(SERVICES.find((s) => s.slug === symptom.service_slug)?.published, symptom.id).toBe(true);
      expect(service?.specialty, symptom.id).toBe(symptom.specialty);
    }
    for (const light of DASH_LIGHTS) {
      if (light.service_slug !== null) expect(published.has(light.service_slug), light.id).toBe(true);
    }
  });

  it("الصياغة احتمال لا تشخيص: كل «الأقرب» جملة تبدأ بها وتنتهي بالفحص، ولكل درجة أولوية سطر، بلا سعر ولا مدة", () => {
    for (const symptom of SYMPTOMS) {
      expect(symptom.note.startsWith("الأقرب"), symptom.id).toBe(true);
      expect(symptom.note.endsWith("ونأكده بالفحص."), symptom.id).toBe(true);
      expect(SYMPTOM_URGENCY_LINES[symptom.urgency], symptom.id).toBeTruthy();
    }
    const texts = [
      ...SYMPTOMS.flatMap((s) => [s.text, s.note]),
      ...DASH_LIGHTS.flatMap((l) => [l.name, l.meaning, l.action]),
      ...Object.values(SYMPTOM_URGENCY_LINES),
      ...Object.values(DASH_LIGHT_COLORS).flatMap((c) => [c.name, c.drive, c.action]),
    ];
    for (const text of texts) expect(text).not.toMatch(/ر\.س|ريال|[0-9٠-٩]/);
  });

  it("اللمبات الحمراء (الحرارة، الزيت، الفرامل) بلا خدمة وإجراؤها السطحة، والصفراء لكل واحدة خدمة حجز", () => {
    const red = DASH_LIGHTS.filter((l) => l.color === "red");
    const yellow = DASH_LIGHTS.filter((l) => l.color === "yellow");
    expect(red.map((l) => l.id).sort()).toEqual(["brakes", "oil", "temperature"]);
    expect(yellow).toHaveLength(5);
    for (const light of red) {
      expect(light.service_slug, light.id).toBeNull();
      expect(light.action).toBe("وقّف واطلب سطحة");
      expect(light.action).toBe(DASH_LIGHT_COLORS.red.action);
      expect(dashLightHref(light)).toBe("/tow");
    }
    for (const light of yellow) {
      expect(light.service_slug, light.id).not.toBeNull();
      expect(light.action).toBe("احجز فحص");
      expect(light.action).toBe(DASH_LIGHT_COLORS.yellow.action);
    }
    expect(DASH_LIGHT_COLORS.red.name).toBe("حمراء");
    expect(DASH_LIGHT_COLORS.yellow.name).toBe("صفراء");
  });

  it("رابط الحجز يحمل الخدمة والعرَض مرمّزاً في الملاحظات", async () => {
    const symptom = await getSymptom("pulls-side");
    expect(symptom).not.toBeNull();
    const href = symptomBookingHref(symptom!);
    expect(href).toBe(`/booking?service=alignment&note=${encodeURIComponent("السيارة تسحب يمين أو يسار")}`);
    expect(href).not.toMatch(/[؀-ۿ ]/);
    const url = new URL(href, "http://td.test");
    expect(url.pathname).toBe("/booking");
    expect(url.searchParams.get("service")).toBe("alignment");
    expect(url.searchParams.get("note")).toBe("السيارة تسحب يمين أو يسار");
    for (const row of SYMPTOMS) {
      const params = new URL(symptomBookingHref(row), "http://td.test").searchParams;
      expect(params.get("service")).toBe(row.service_slug);
      expect(params.get("note")).toBe(row.text);
    }
  });

  it("رابط اللمبة الصفراء بنفس الشكل، وملاحظته «لمبة <الاسم> ولّعت»", () => {
    const battery = DASH_LIGHTS.find((l) => l.id === "battery")!;
    expect(dashLightNote(battery)).toBe("لمبة البطارية ولّعت");
    const url = new URL(dashLightHref(battery), "http://td.test");
    expect(url.pathname).toBe("/booking");
    expect(url.searchParams.get("service")).toBe("alternator-starter");
    expect(url.searchParams.get("note")).toBe("لمبة البطارية ولّعت");
  });

  it("getSymptom يرجع null لرقم غير موجود", async () => {
    expect(await getSymptom("nope")).toBeNull();
  });
});
