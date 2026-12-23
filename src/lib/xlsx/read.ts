/**
 * قراءة ملف ‎.xlsx‎: sharedStrings وinline والأرقام والمنطقي. قراءة بتعابير منتظمة على XML المعروف
 * (لا مفسّر DOM)، تكفي ملفات Excel وLibreOffice وما نكتبه نحن. الفك محدود الحجم حمايةً من ملف مضغوط
 * مفخَّخ.
 */
import { strFromU8, unzipSync } from "fflate";
import type { XlsxCell, XlsxSheet, XlsxWorkbook } from "./types";

/** أكبر ملف نقبله، وأكبر حجم بعد الفك */
export const XLSX_MAX_BYTES = 5 * 1024 * 1024;
const MAX_UNZIPPED = 40 * 1024 * 1024;

export class XlsxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XlsxError";
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body] ?? whole;
  });
}

/** «B3» → فهرس العمود 1 */
export function columnIndex(ref: string): number {
  const letters = /^[A-Za-z]+/.exec(ref)?.[0].toUpperCase() ?? "";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** كل ما بين وسوم ‎<t>‎ في عنصر (النص العادي والمنسّق) */
function textOf(xml: string): string {
  let out = "";
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out += m[1] ? decodeXml(m[1]) : "";
  return out;
}

function sharedStringsOf(xml: string | undefined): string[] {
  if (!xml) return [];
  const out: string[] = [];
  const re = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si(?:\s[^>]*)?\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(m[1] ? textOf(m[1]) : "");
  return out;
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
  return m ? decodeXml(m[1]) : null;
}

function parseSheet(xml: string, shared: readonly string[]): XlsxCell[][] {
  const rows: XlsxCell[][] = [];
  const rowRe = /<row(\s[^>]*?)?\/>|<row(\s[^>]*)?>([\s\S]*?)<\/row>/g;
  let rowAuto = 0;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml))) {
    const rowTag = rm[1] ?? rm[2] ?? "";
    const declared = Number(attr(rowTag, "r"));
    const rowIndex = Number.isInteger(declared) && declared > 0 ? declared - 1 : rowAuto;
    rowAuto = rowIndex + 1;
    if (rowIndex > 200000) throw new XlsxError("الملف فيه صفوف أكثر من المسموح.");
    const body = rm[3] ?? "";
    const cells: XlsxCell[] = [];
    const cellRe = /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g;
    let colAuto = 0;
    let cm: RegExpExecArray | null;
    while ((cm = cellRe.exec(body))) {
      const tag = cm[1] ?? "";
      const ref = attr(tag, "r");
      const col = ref ? columnIndex(ref) : colAuto;
      colAuto = col + 1;
      if (col < 0 || col > 200) continue;
      const type = attr(tag, "t");
      const inner = cm[2] ?? "";
      let value: XlsxCell = null;
      if (type === "inlineStr") {
        value = textOf(inner);
      } else {
        const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        if (v !== undefined) {
          const raw = decodeXml(v);
          if (type === "s") value = shared[Number(raw)] ?? null;
          else if (type === "str") value = raw;
          else if (type === "b") value = raw === "1" || raw.toLowerCase() === "true";
          else if (type === "e") value = null;
          else {
            const n = Number(raw);
            value = raw.trim() !== "" && Number.isFinite(n) ? n : raw;
          }
        }
      }
      while (cells.length < col) cells.push(null);
      cells[col] = value;
    }
    while (rows.length < rowIndex) rows.push([]);
    rows[rowIndex] = cells;
  }
  return rows;
}

/** بايتات ‎.xlsx‎ → أوراقها بصفوفها. يرمي XlsxError برسالة عربية إن لم يكن الملف مصنفاً صالحاً */
export function readXlsx(data: Uint8Array): XlsxWorkbook {
  if (data.byteLength > XLSX_MAX_BYTES) throw new XlsxError("الملف أكبر من 5 ميجا.");
  let files: Record<string, Uint8Array>;
  try {
    let total = 0;
    files = unzipSync(data, {
      filter: (file) => {
        total += file.originalSize;
        if (total > MAX_UNZIPPED) throw new XlsxError("الملف أكبر من المسموح بعد الفك.");
        return /^(xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml))$/.test(file.name);
      },
    });
  } catch (error) {
    if (error instanceof XlsxError) throw error;
    throw new XlsxError("الملف ما هو ملف Excel (‎.xlsx‎) صالح.");
  }
  const text = (name: string): string | undefined => (files[name] ? strFromU8(files[name]) : undefined);
  const workbook = text("xl/workbook.xml");
  if (!workbook) throw new XlsxError("الملف ما هو ملف Excel (‎.xlsx‎) صالح.");

  const rels = new Map<string, string>();
  const relsXml = text("xl/_rels/workbook.xml.rels") ?? "";
  for (const m of relsXml.matchAll(/<Relationship\s[^>]*?\/?>/g)) {
    const id = attr(m[0], "Id");
    const target = attr(m[0], "Target");
    if (id && target) rels.set(id, target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`);
  }
  const shared = sharedStringsOf(text("xl/sharedStrings.xml"));

  const sheets: XlsxSheet[] = [];
  for (const m of workbook.matchAll(/<sheet\s[^>]*?\/?>/g)) {
    const name = attr(m[0], "name") ?? `Sheet${sheets.length + 1}`;
    const rid = attr(m[0], "r:id") ?? attr(m[0], "id");
    const path = (rid && rels.get(rid)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
    const xml = text(path);
    if (xml === undefined) continue;
    sheets.push({ name, rows: parseSheet(xml, shared) });
  }
  if (sheets.length === 0) throw new XlsxError("ما لقيت أي ورقة في الملف.");
  return { sheets };
}
