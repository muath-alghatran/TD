import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { batchRows, parsePriceSheet, priceSheetCells, priceRowKey, itemKey, type CurrentPrice, type PriceCatalog, type PriceSheetRow } from "./prices";
import { formatRiyal, halalasToRiyal, parseRiyalToHalalas } from "./money";
import { readXlsx, writeXlsx, XlsxError } from "./index";

describe("الريال والهللة", () => {
  it("يحوّل بلا أخطاء كسور", () => {
    for (const h of [0, 1, 7, 10, 29, 30, 57, 99, 100, 1250, 85000, 123457, 99999999]) {
      const riyal = halalasToRiyal(h);
      expect(parseRiyalToHalalas(riyal)).toEqual({ ok: true, halalas: h });
      expect(parseRiyalToHalalas(String(riyal))).toEqual({ ok: true, halalas: h });
    }
    // 0.1 + 0.2 و1.15 و4.35: أمثلة الكسور العشرية الكلاسيكية
    expect(parseRiyalToHalalas(0.1 + 0.2)).toEqual({ ok: true, halalas: 30 });
    expect(parseRiyalToHalalas(0.125)).toEqual({ ok: false, reason: "too_many_decimals" });
    expect(parseRiyalToHalalas(1.15)).toEqual({ ok: true, halalas: 115 });
    expect(parseRiyalToHalalas(4.35)).toEqual({ ok: true, halalas: 435 });
    expect(parseRiyalToHalalas(1234.56)).toEqual({ ok: true, halalas: 123456 });
    expect(parseRiyalToHalalas(1234.5600000000002)).toEqual({ ok: true, halalas: 123456 });
  });

  it("يقبل نصوص الكتابة اليدوية ويرفض الخطأ", () => {
    expect(parseRiyalToHalalas("1,250.50")).toEqual({ ok: true, halalas: 125050 });
    expect(parseRiyalToHalalas(" ٨٥٠ ر.س ")).toEqual({ ok: true, halalas: 85000 });
    expect(parseRiyalToHalalas("12.5")).toEqual({ ok: true, halalas: 1250 });
    expect(parseRiyalToHalalas("12.50")).toEqual({ ok: true, halalas: 1250 });
    expect(parseRiyalToHalalas("0")).toEqual({ ok: true, halalas: 0 });
    expect(parseRiyalToHalalas("-5")).toEqual({ ok: false, reason: "negative" });
    expect(parseRiyalToHalalas(-5)).toEqual({ ok: false, reason: "negative" });
    expect(parseRiyalToHalalas("abc")).toEqual({ ok: false, reason: "not_number" });
    expect(parseRiyalToHalalas("")).toEqual({ ok: false, reason: "not_number" });
    expect(parseRiyalToHalalas("12.345")).toEqual({ ok: false, reason: "too_many_decimals" });
    expect(parseRiyalToHalalas("1e3")).toEqual({ ok: false, reason: "not_number" });
    expect(parseRiyalToHalalas(Number.NaN)).toEqual({ ok: false, reason: "not_number" });
    expect(parseRiyalToHalalas(2_000_000)).toEqual({ ok: false, reason: "too_large" });
  });

  it("يعرض الهللة ريالاً", () => {
    expect(formatRiyal(85000)).toBe("850");
    expect(formatRiyal(125050)).toBe("1,250.50");
    expect(formatRiyal(7)).toBe("0.07");
    expect(formatRiyal(null)).toBe("—");
  });
});

describe("كتابة وقراءة xlsx", () => {
  const rows = [
    ["نوع البند", "المرجع", "السعر"],
    ["قطعة", "alternator & <co>", 850.5],
    ["نص \"مقتبس\" 'و' سطرين\nهنا", null, true],
    [],
    ["آخر", "", 0],
  ];

  it("الكتابة ثم القراءة ترجع نفس البيانات", () => {
    const bytes = writeXlsx([{ name: "الأسعار", rows }]);
    const book = readXlsx(bytes);
    expect(book.sheets).toHaveLength(1);
    expect(book.sheets[0].name).toBe("الأسعار");
    const got = book.sheets[0].rows;
    expect(got[0]).toEqual(["نوع البند", "المرجع", "السعر"]);
    expect(got[1]).toEqual(["قطعة", "alternator & <co>", 850.5]);
    expect(got[2]).toEqual(["نص \"مقتبس\" 'و' سطرين\nهنا", null, true]);
    expect(got[3]).toEqual([]);
    expect(got[4]).toEqual(["آخر", null, 0]);
  });

  it("الورقة من اليمين لليسار والترويسة مثبتة والنصوص inline", () => {
    const files = unzipSync(writeXlsx([{ name: "ورقة", rows }]));
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('rightToLeft="1"');
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('t="inlineStr"');
    expect(files["xl/sharedStrings.xml"]).toBeUndefined();
    expect(strFromU8(files["[Content_Types].xml"])).toContain("worksheet+xml");
  });

  it("يقرأ sharedStrings وinline والمنسّق والخانات المتخطاة", () => {
    const sheet =
      '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
      '<row r="3"><c r="B3"><v>12.5</v></c><c r="D3" t="inlineStr"><is><t>سطر</t></is></c><c r="E3" t="b"><v>0</v></c><c r="F3" t="str"><v>معادلة</v></c></row>' +
      '<row r="4"/>' +
      '<row r="5"><c r="A5" s="2"/><c r="B5" t="e"><v>#N/A</v></c></row>' +
      "</sheetData></worksheet>";
    const shared =
      '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="2" uniqueCount="2">' +
      "<si><t>أول</t></si><si><r><t>ثا</t></r><r><rPr><b/></rPr><t xml:space=\"preserve\">ني &amp; ثالث</t></r></si></sst>";
    const zip = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "xl/workbook.xml": strToU8('<workbook xmlns:r="x"><sheets><sheet name="س1" sheetId="1" r:id="rId9"/></sheets></workbook>'),
      "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId9" Type="t" Target="worksheets/sheet7.xml"/></Relationships>'),
      "xl/worksheets/sheet7.xml": strToU8(sheet),
      "xl/sharedStrings.xml": strToU8(shared),
    });
    const [s] = readXlsx(zip).sheets;
    expect(s.name).toBe("س1");
    expect(s.rows[0]).toEqual(["أول", null, "ثاني & ثالث"]);
    expect(s.rows[1]).toEqual([]);
    expect(s.rows[2]).toEqual([null, 12.5, null, "سطر", false, "معادلة"]);
    expect(s.rows[3]).toEqual([]);
    expect(s.rows[4]).toEqual([null, null]);
  });

  it("يرفض ما ليس xlsx برسالة عربية", () => {
    expect(() => readXlsx(strToU8("hello"))).toThrow(XlsxError);
    expect(() => readXlsx(zipSync({ "a.txt": strToU8("x") }))).toThrow(/ما هو ملف Excel/);
  });
});

const CATALOG: PriceCatalog = {
  grades: [
    { key: "agency", name: "وكالة" },
    { key: "first", name: "درجة أولى" },
  ],
  items: new Set([itemKey("part", "alternator"), itemKey("part", "starter"), itemKey("labor", "alignment"), itemKey("key_set", "k1"), itemKey("tow", "in_hail:0-10")]),
  generations: new Set(["toyota-land-cruiser-j200", "toyota-camry-xv70"]),
  names: new Map([[itemKey("part", "alternator"), "دينمو"]]),
};
const CURRENT = new Map<string, CurrentPrice>([
  [priceRowKey("part", "alternator", "agency", null), { price: 85000, warranty_months: 12, available: true }],
  [priceRowKey("part", "alternator", "first", null), { price: null, warranty_months: null, available: null }],
  [priceRowKey("part", "alternator", "agency", "toyota-land-cruiser-j200"), { price: 120000, warranty_months: null, available: null }],
]);

const HEADER = ["نوع البند", "المرجع", "الاسم", "الجودة", "الجيل", "السعر (ريال)", "الضمان (أشهر)", "التوفر"];

describe("ورقة الأسعار", () => {
  it("التصدير ثم قراءة الملف يرجع نفس الصفوف بلا فروقات", () => {
    const exported: PriceSheetRow[] = [
      { item_type: "part", item_ref: "alternator", name: "دينمو", grade: "agency", generation_id: null, price: 85000, warranty_months: 12, available: true },
      { item_type: "part", item_ref: "alternator", name: "دينمو", grade: "first", generation_id: null, price: null, warranty_months: null, available: null },
      { item_type: "part", item_ref: "alternator", name: "دينمو", grade: "agency", generation_id: "toyota-land-cruiser-j200", generation_name: "J200", price: 120000, warranty_months: null, available: null },
    ];
    const book = readXlsx(writeXlsx([{ name: "الأسعار", rows: priceSheetCells(exported, CATALOG.grades) }]));
    const result = parsePriceSheet(book.sheets[0].rows, CATALOG, CURRENT);
    expect(result.fileErrors).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(result.counts).toMatchObject({ rows: 3, valid: 3, changed: 0, unchanged: 3 });
    expect(result.parsed.map((p) => p.price)).toEqual([85000, null, 120000]);
  });

  it("المعاينة: القديم والجديد لكل صف، والجديد والمسح", () => {
    const rows = [
      HEADER,
      ["قطعة", "alternator", "", "وكالة", "", 860, 12, "غير متوفر"],
      ["part", "alternator", "", "first", "", "700.25", 6, ""],
      ["قطعة", "starter", "", "agency", "", 300, "", "متوفر"],
      ["قطعة", "alternator", "", "وكالة", "toyota-land-cruiser-j200", "", "", ""],
    ];
    const result = parsePriceSheet(rows, CATALOG, CURRENT);
    expect(result.errors).toEqual([]);
    expect(result.counts).toMatchObject({ rows: 4, changed: 4, unchanged: 0, created: 2, cleared: 1 });
    const [a, b, c, d] = result.diff;
    expect(a.changes).toEqual([
      { field: "price", old: 85000, new: 86000 },
      { field: "available", old: true, new: false },
    ]);
    expect(a.name).toBe("دينمو");
    expect(b.created).toBe(true);
    expect(b.changes).toEqual([
      { field: "price", old: null, new: 70025 },
      { field: "warranty_months", old: null, new: 6 },
    ]);
    expect(c.created).toBe(true);
    expect(d.changes).toEqual([{ field: "price", old: 120000, new: null }]);
    const batch = batchRows(result.diff);
    expect(batch[0]).toEqual({ item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, price: 86000, available: false });
    expect(batch[3]).toMatchObject({ generation_id: "toyota-land-cruiser-j200", price: null });
  });

  it("التحقق: مفتاح مجهول وسعر سالب وغير رقمي وصف مكرر وجودة أو جيل غير موجود", () => {
    const rows = [
      HEADER,
      ["قطعة", "nope", "", "agency", "", 100, "", ""], // 2 مفتاح مجهول
      ["قطعة", "alternator", "", "agency", "", -5, "", ""], // 3 سالب
      ["قطعة", "alternator", "", "first", "", "مئة", "", ""], // 4 غير رقمي
      ["قطعة", "starter", "", "gold", "", 100, "", ""], // 5 جودة غير موجودة
      ["قطعة", "starter", "", "agency", "no-gen", 100, "", ""], // 6 جيل غير موجود
      ["قطعة", "starter", "", "", "", 100, "", ""], // 7 جودة ناقصة
      ["شغل يد", "alignment", "", "agency", "", 100, "", ""], // 8 جودة لا تصح
      ["قطعة", "starter", "", "agency", "", 100, "", ""], // 9 صالح
      ["قطعة", "starter", "", "وكالة", "", 110, "", ""], // 10 مكرر
      ["كذا", "x", "", "", "", 1, "", ""], // 11 نوع مجهول
      ["قطعة", "starter", "", "first", "", 12.345, "", ""], // 12 منزلتان
      ["قطعة", "starter", "", "first", "", 100, 1.5, ""], // 13 ضمان
      ["قطعة", "starter", "", "first", "", 100, "", "ربما"], // 14 توفر
    ];
    const result = parsePriceSheet(rows, CATALOG, CURRENT);
    const byRow = new Map(result.errors.map((e) => [e.row, e]));
    expect([...byRow.keys()].sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14]);
    expect(byRow.get(2)?.message).toContain("nope");
    expect(byRow.get(3)?.message).toContain("سالب");
    expect(byRow.get(4)?.message).toContain("رقماً");
    expect(byRow.get(10)?.message).toContain("الصف 9");
    expect(result.counts.errors).toBe(12);
    expect(result.counts.valid).toBe(1);
  });

  it("ترويسة ناقصة وملف بلا صفوف", () => {
    expect(parsePriceSheet([["أ", "ب"]], CATALOG, CURRENT).fileErrors[0]).toContain("الترويسة ناقصة");
    expect(parsePriceSheet([HEADER, [], [null, null]], CATALOG, CURRENT).fileErrors).toEqual(["الملف ما فيه صفوف أسعار."]);
  });

  it("الأعمدة تُقرأ بأسمائها لا بترتيبها", () => {
    const rows = [
      ["التوفر", "السعر (ريال)", "المرجع", "نوع البند", "الجودة"],
      ["متوفر", 900, "alternator", "قطعة", "وكالة"],
    ];
    const result = parsePriceSheet(rows, CATALOG, CURRENT);
    expect(result.errors).toEqual([]);
    expect(result.diff[0].changes.map((c) => c.field)).toEqual(["price"]);
  });
});
