import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePartsGlossary, parsePriceList } from "../../scripts/parts-data-csv";
import { PART_PRICES } from "./parts-prices";
import { PART_TYPES } from "./parts-dictionary";
import { PART_CATEGORIES, QUALITY_TIERS } from "./parts-schema";
import { buildPartNotFoundMessage } from "./whatsapp-requests";

const read = (name: string) => readFileSync(new URL(`../../docs/data/${name}`, import.meta.url), "utf8");
const GLOSSARY = parsePartsGlossary(read("parts-glossary-seed.csv"));
const PRICE_LIST = parsePriceList(read("parts-price-list.csv"), GLOSSARY);

describe("سلامة القاموس وقائمة الأسعار", () => {
  it("127 نوعاً في 14 فئة، ولكل فئة أنواع", () => {
    expect(GLOSSARY).toHaveLength(127);
    expect(PART_CATEGORIES).toHaveLength(14);
    for (const c of PART_CATEGORIES) expect(GLOSSARY.some((t) => t.category === c.key), c.key).toBe(true);
  });

  it("كل part_type_key في القائمة موجود في القاموس", () => {
    const keys = new Set(GLOSSARY.map((t) => t.key));
    for (const row of PRICE_LIST) expect(keys.has(row.key), row.key).toBe(true);
  });

  it("كل سعر بين min_sar وmax_sar", () => {
    for (const row of PRICE_LIST) {
      expect(row.price, `${row.key} ${row.tier}`).toBeGreaterThanOrEqual(row.min);
      expect(row.price, `${row.key} ${row.tier}`).toBeLessThanOrEqual(row.max);
    }
  });

  it("مستويات الجودة من القائمة المسموحة فقط، ولا سطرين لنفس النوع والجودة", () => {
    const pairs = PRICE_LIST.map((r) => `${r.key}|${r.tier}`);
    expect(new Set(pairs).size).toBe(pairs.length);
    for (const r of PRICE_LIST) expect(QUALITY_TIERS).toContain(r.tier);
  });

  it("الأنواع الشائعة من خارج الملف (17) بلا سعر — والباقي له سعر", () => {
    const priced = new Set(PRICE_LIST.map((r) => r.key));
    const unpriced = GLOSSARY.filter((t) => !priced.has(t.key));
    expect(unpriced).toHaveLength(17);
    expect(unpriced.every((t) => t.confidence === "common")).toBe(true);
  });

  it("الملفان المولَّدان مطابقان للـCSV — شغّل npm run catalog:parts بعد أي تعديل", () => {
    expect(PART_TYPES).toEqual(GLOSSARY);
    expect(PART_PRICES).toEqual(PRICE_LIST.map(({ key, tier, price }) => ({ key, tier, price })));
  });
});

describe("«ما لقيت قطعتي» على واتساب", () => {
  const vehicle = { label: "تويوتا كامري 2017", generationCode: "XV50", vin: "" };

  it("«ما لقيت قطعتي» ينقل النص كما كتبه العميل", () => {
    expect(buildPartNotFoundMessage({ vehicle, searchText: "لمبة خلفية" })).toContain("«لمبة خلفية»");
    expect(buildPartNotFoundMessage({ vehicle: null, searchText: "x" })).not.toContain("السيارة:");
  });
});
