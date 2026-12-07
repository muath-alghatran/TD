import { describe, expect, it } from "vitest";
import { VEHICLE_GENERATIONS } from "@/data/vehicle-generations";
import { VEHICLES } from "@/data/vehicles";
import { parseVehicleDraft } from "./current-vehicle";
import { vehicleLabel, type GaragedVehicle } from "./garage";
import {
  DEFAULT_BODY,
  EMPTY_VEHICLE,
  bodyOfChosen,
  garageDraft,
  garageRecordOf,
  garagedGeneration,
  initialVehicleDraft,
  isModelYear,
  modelYears,
  pickerStep,
  rememberVehicle,
  requestVehicle,
  resolveVehicle,
  type VehicleCatalog,
  type VehicleDraft,
} from "./vehicle-choice";

const catalog: VehicleCatalog = { vehicles: VEHICLES, generations: VEHICLE_GENERATIONS };

/** موديل بلا أجيال مسجلة (من الخمسين غير المفعّلة) */
const NO_GENERATIONS = VEHICLES.find((v) => !VEHICLE_GENERATIONS.some((g) => g.vehicle_slug === v.slug))!;

function list(overrides: Partial<VehicleDraft>): VehicleDraft {
  return { ...EMPTY_VEHICLE, ...overrides };
}

function car(id: string, overrides: Partial<GaragedVehicle> = {}): GaragedVehicle {
  return { id, make: "تويوتا", model: "كامري", year: 2020, trim: "", vin: "", plate: "—", savedAt: "2026-12-01T09:00:00.000Z", slug: "toyota-camry", ...overrides };
}

const CAMRY = list({ brand: "تويوتا", slug: "toyota-camry" });
const CAMRY_XV70 = list({ brand: "تويوتا", slug: "toyota-camry", generationId: "toyota-camry-xv70" });
const SHAS = list({ brand: "تويوتا", slug: "toyota-land-cruiser-70" });

describe("منتقي السيارة الموحد — الخطوات", () => {
  it("ماركة، ثم موديل، ثم جيل", () => {
    expect(pickerStep(EMPTY_VEHICLE, catalog)).toBe("brand");
    expect(pickerStep(list({ brand: "تويوتا" }), catalog)).toBe("model");
    expect(pickerStep(CAMRY, catalog)).toBe("generation");
    expect(pickerStep(CAMRY_XV70, catalog)).toBe("done");
  });

  it("الموديل بجيل واحد ينتهي عند الموديل", () => {
    expect(pickerStep(SHAS, catalog)).toBe("done");
  });

  it("الموديل بلا أجيال مسجلة يطلب السنة", () => {
    const draft = list({ brand: NO_GENERATIONS.brand_ar, slug: NO_GENERATIONS.slug });
    expect(pickerStep(draft, catalog)).toBe("year");
    expect(pickerStep({ ...draft, year: "1800" }, catalog)).toBe("year");
    expect(pickerStep({ ...draft, year: "2021" }, catalog)).toBe("done");
  });

  it("موديل لا يتبع الماركة المختارة يرجع لخطوة الموديل", () => {
    expect(pickerStep(list({ brand: "هوندا", slug: "toyota-camry" }), catalog)).toBe("model");
  });

  it("جيل ليس من أجيال الموديل لا يُعتمد", () => {
    expect(pickerStep(list({ brand: "تويوتا", slug: "toyota-camry", generationId: "toyota-yaris-xp150" }), catalog)).toBe("generation");
  });

  it("سنوات الصنع من السنة القادمة إلى 1990", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const years = modelYears(now);
    expect(years[0]).toBe(2027);
    expect(years.at(-1)).toBe(1990);
    expect(isModelYear(2027, now)).toBe(true);
    expect(isModelYear(2028, now)).toBe(false);
    expect(isModelYear(1989, now)).toBe(false);
    expect(isModelYear(2020.5, now)).toBe(false);
  });
});

describe("السيارة كما تُرسل مع الطلب", () => {
  it("من القائمة بجيلها: الاسم ومعه سنوات الجيل، ومعرّف الجيل", () => {
    expect(resolveVehicle(CAMRY_XV70, [], catalog)).toEqual({
      vehicle_id: null,
      vehicle_slug: "toyota-camry",
      vehicle_label: "تويوتا كامري 2017-2024",
      generation_id: "toyota-camry-xv70",
    });
    expect(resolveVehicle(CAMRY, [], catalog)).toBeNull();
  });

  it("الموديل بجيل واحد: الاسم بلا سنوات، والجيل معروف", () => {
    expect(resolveVehicle(SHAS, [], catalog)).toMatchObject({
      vehicle_label: "تويوتا لاندكروزر 70 (شاص)",
      generation_id: "toyota-land-cruiser-70-j70",
    });
  });

  it("الموديل بلا أجيال: الاسم بسنته، ولا جيل", () => {
    const draft = list({ brand: NO_GENERATIONS.brand_ar, slug: NO_GENERATIONS.slug, year: "2021" });
    expect(resolveVehicle(draft, [], catalog)).toEqual({
      vehicle_id: null,
      vehicle_slug: NO_GENERATIONS.slug,
      vehicle_label: `${NO_GENERATIONS.brand_ar} ${NO_GENERATIONS.model_ar} 2021`,
      generation_id: null,
    });
  });

  it("«سيارتك مو في القائمة؟»: ثلاثة أحرف على الأقل، بلا موديل ولا جيل", () => {
    expect(resolveVehicle(list({ mode: { kind: "other" }, otherText: " ب " }), [], catalog)).toBeNull();
    expect(resolveVehicle(list({ mode: { kind: "other" }, otherText: " بيجو 3008 2021 " }), [], catalog)).toEqual({
      vehicle_id: null,
      vehicle_slug: null,
      vehicle_label: "بيجو 3008 2021",
      generation_id: null,
    });
  });

  it("من كراجي: بمعرّفها واسمها، وجيلها المحفوظ أو المستنتج من سنتها", () => {
    const byYear = car("a", { year: 2020 });
    const saved = car("b", { year: 0, generationId: "toyota-camry-xv50", generationLabel: "2011-2017" });
    const garage = [byYear, saved];
    expect(resolveVehicle(garageDraft("a"), garage, catalog)).toEqual({
      vehicle_id: "a",
      vehicle_slug: "toyota-camry",
      vehicle_label: "تويوتا كامري 2020",
      generation_id: "toyota-camry-xv70",
    });
    expect(resolveVehicle(garageDraft("b"), garage, catalog)).toMatchObject({ vehicle_label: "تويوتا كامري 2011-2017", generation_id: "toyota-camry-xv50" });
    expect(resolveVehicle(garageDraft("missing"), garage, catalog)).toBeNull();
  });

  it("أعمدة الطلب: الجيل في vehicle_generation_id", () => {
    expect(requestVehicle({ vehicle_id: "a", vehicle_slug: "toyota-camry", vehicle_label: "تويوتا كامري 2020", generation_id: "toyota-camry-xv70" })).toEqual({
      vehicle_id: "a",
      vehicle_slug: "toyota-camry",
      vehicle_label: "تويوتا كامري 2020",
      vehicle_generation_id: "toyota-camry-xv70",
    });
  });
});

describe("هيكل السيارة المختارة لمخطط السيارة", () => {
  it("من جيلها إن عُرف، ثم من موديلها", () => {
    expect(bodyOfChosen({ vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200" }, catalog)).toBe("suv-large");
    expect(bodyOfChosen({ vehicle_slug: "toyota-land-cruiser-70", generation_id: null }, catalog)).toBe("pickup");
    // جيل غير معروف في الجدول: يُرجع لهيكل الموديل
    expect(bodyOfChosen({ vehicle_slug: "toyota-hilux", generation_id: "غير-موجود" }, catalog)).toBe("pickup");
  });

  it("بلا سيارة، أو بسيارة مكتوبة كتابة حرة: الهيكل الافتراضي", () => {
    expect(bodyOfChosen(null, catalog)).toBe(DEFAULT_BODY);
    expect(bodyOfChosen({ vehicle_slug: null, generation_id: null }, catalog)).toBe(DEFAULT_BODY);
    expect(DEFAULT_BODY).toBe("sedan-mid");
  });

  it("الجيل يغلب الموديل حين يختلف هيكله", () => {
    const custom: VehicleCatalog = {
      vehicles: catalog.vehicles,
      generations: [{ ...VEHICLE_GENERATIONS.find((g) => g.id === "toyota-camry-xv70")!, body: "hatchback" }],
    };
    expect(bodyOfChosen({ vehicle_slug: "toyota-camry", generation_id: "toyota-camry-xv70" }, custom)).toBe("hatchback");
  });
});

describe("جيل سيارة كراجي", () => {
  it("سنة التحول بين جيلين لا يُجزم فيها، وتُرجع الجيلين ليختار العميل", () => {
    const { generation, candidates } = garagedGeneration(car("a", { year: 2017 }), VEHICLE_GENERATIONS);
    expect(generation).toBeNull();
    expect(candidates.map((g) => g.id)).toEqual(["toyota-camry-xv50", "toyota-camry-xv70"]);
  });

  it("السنة داخل جيل واحد تحدده، والمحفوظ يتقدم على السنة", () => {
    expect(garagedGeneration(car("a", { year: 2020 }), VEHICLE_GENERATIONS).generation?.id).toBe("toyota-camry-xv70");
    expect(garagedGeneration(car("a", { year: 2020, generationId: "toyota-camry-xv50" }), VEHICLE_GENERATIONS).generation?.id).toBe("toyota-camry-xv50");
  });

  it("الموديل بجيل واحد جيله معروف بلا سنة، وسيارة «أخرى» بلا جيل", () => {
    expect(garagedGeneration(car("a", { slug: "toyota-land-cruiser-70", year: 0 }), VEHICLE_GENERATIONS).generation?.id).toBe("toyota-land-cruiser-70-j70");
    expect(garagedGeneration(car("a", { slug: undefined }), VEHICLE_GENERATIONS)).toEqual({ generation: null, candidates: [] });
  });
});

describe("الحفظ في كراجي بعد أول طلب", () => {
  it("سجل سيارة القائمة بجيلها: السنة 0، ومعها الجيل ورمزه وهيكله", () => {
    expect(garageRecordOf(CAMRY_XV70, catalog)).toEqual({
      make: "تويوتا",
      model: "كامري",
      year: 0,
      trim: "",
      vin: "",
      plate: "—",
      slug: "toyota-camry",
      body: "sedan-mid",
      generationId: "toyota-camry-xv70",
      generationLabel: "2017-2024",
      generationCode: "XV70",
    });
    expect(vehicleLabel(garageRecordOf(CAMRY_XV70, catalog)!)).toBe("تويوتا كامري 2017-2024");
  });

  it("الجيل الوحيد لا يُكتب في الاسم، والموديل بلا أجيال يُحفظ بسنته", () => {
    expect(garageRecordOf(SHAS, catalog, "ر ن ح 4729")).toMatchObject({ year: 0, generationId: "toyota-land-cruiser-70-j70", generationLabel: "", plate: "ر ن ح 4729" });
    const byYear = garageRecordOf(list({ brand: NO_GENERATIONS.brand_ar, slug: NO_GENERATIONS.slug, year: "2021" }), catalog);
    expect(byYear).toMatchObject({ year: 2021, slug: NO_GENERATIONS.slug, body: NO_GENERATIONS.body });
    expect(byYear).not.toHaveProperty("generationId");
  });

  it("الاختيار الناقص وسيارة كراجي والمكتوبة لا سجل لها", () => {
    expect(garageRecordOf(CAMRY, catalog)).toBeNull();
    expect(garageRecordOf(garageDraft("a"), catalog)).toBeNull();
    expect(garageRecordOf(list({ mode: { kind: "other" }, otherText: "بيجو 3008" }), catalog)).toBeNull();
  });

  it("سيارة القائمة تُحفظ مرة واحدة، والطلب يأخذ معرّفها", () => {
    const chosen = resolveVehicle(CAMRY_XV70, [], catalog)!;
    const saved: Omit<GaragedVehicle, "id" | "savedAt">[] = [];
    const save = (v: Omit<GaragedVehicle, "id" | "savedAt">): GaragedVehicle => {
      saved.push(v);
      return { ...v, id: "new", savedAt: "2026-12-05T09:00:00.000Z" };
    };
    expect(rememberVehicle(CAMRY_XV70, chosen, catalog, [], save)).toEqual({ ...chosen, vehicle_id: "new" });
    expect(saved).toHaveLength(1);

    // نفس الموديل بنفس الجيل موجود في كراجي: لا حفظ ثانٍ
    const garage = [car("old", { year: 0, generationId: "toyota-camry-xv70" })];
    expect(rememberVehicle(CAMRY_XV70, chosen, catalog, garage, save).vehicle_id).toBe("old");
    // جيل آخر من نفس الموديل سيارة ثانية
    const other = [car("xv50", { year: 0, generationId: "toyota-camry-xv50" })];
    expect(rememberVehicle(CAMRY_XV70, chosen, catalog, other, save).vehicle_id).toBe("new");
    expect(saved).toHaveLength(2);
  });

  it("سيارة كراجي ترجع كما هي، والمكتوبة لا تُحفظ", () => {
    const save = () => {
      throw new Error("لا حفظ");
    };
    const garage = [car("a")];
    const fromGarage = resolveVehicle(garageDraft("a"), garage, catalog)!;
    expect(rememberVehicle(garageDraft("a"), fromGarage, catalog, garage, save)).toBe(fromGarage);
    const otherDraft = list({ mode: { kind: "other" }, otherText: "بيجو 3008 2021" });
    const other = resolveVehicle(otherDraft, garage, catalog)!;
    expect(rememberVehicle(otherDraft, other, catalog, garage, save)).toBe(other);
  });
});

describe("سيارتك الحالية", () => {
  it("المسودة الأولى: المطلوبة بالرابط، ثم آخر سيارة في كراجي، ثم الاختيار من القائمة", () => {
    const garage = [car("a"), car("b")];
    expect(initialVehicleDraft(garage, "a")).toEqual(garageDraft("a"));
    expect(initialVehicleDraft(garage, "missing")).toEqual(garageDraft("b"));
    expect(initialVehicleDraft(garage)).toEqual(garageDraft("b"));
    expect(initialVehicleDraft([])).toEqual(EMPTY_VEHICLE);
  });

  it("مسودة الجلسة تُقرأ بشكلها الكامل فقط", () => {
    expect(parseVehicleDraft(JSON.stringify(CAMRY_XV70))).toEqual(CAMRY_XV70);
    expect(parseVehicleDraft(JSON.stringify(garageDraft("a")))).toEqual(garageDraft("a"));
    expect(parseVehicleDraft(null)).toBeNull();
    expect(parseVehicleDraft("{")).toBeNull();
    expect(parseVehicleDraft(JSON.stringify({ mode: { kind: "garage" }, brand: "", slug: "", generationId: "", year: "", otherText: "" }))).toBeNull();
    expect(parseVehicleDraft(JSON.stringify({ mode: { kind: "list" }, brand: "تويوتا" }))).toBeNull();
  });
});
