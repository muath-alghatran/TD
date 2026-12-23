/**
 * بيانات الصورة المخفية في الخادم (الملحق ب 5.6): المتصفح يعيد رسم الصورة فتسقط منها بيانات EXIF ومنها
 * الموقع، والخادم لا يثق بذلك وحده — يعرف صيغة الملف من بايتاته، ويقرأ أبعاده، ويحذف ما بقي من بيانات
 * وصفية قبل الحفظ:
 * - JPEG: مقاطع APP1 (EXIF وXMP) وAPP13 (IPTC) وAPP2 غير ملف الألوان، وAPP3 إلى APP15 عدا APP14،
 *   والتعليقات (COM). يبقى JFIF وملف الألوان وAdobe.
 * - PNG: eXIf وtEXt وzTXt وiTXt وtIME.
 * - WebP: مقطعا EXIF وXMP، وعلامتاهما في VP8X، ويُصحَّح طول RIFF.
 * دوال صافية بلا Node ولا DOM (Uint8Array فقط)، آمنة للمتصفح والخادم.
 */
import type { MediaType } from "./types";

function ascii(bytes: Uint8Array, at: number, length: number): string {
  let out = "";
  for (let i = 0; i < length && at + i < bytes.length; i++) out += String.fromCharCode(bytes[at + i]);
  return out;
}

const be16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const be32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const le16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const le24 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const le32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** صيغة الصورة من أول بايتاتها، لا من اسمها ولا من نوعها المعلن */
export function sniffImage(bytes: Uint8Array): MediaType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 3) === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a) return "image/png";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  return null;
}

/* ───────────── الأبعاد ───────────── */

function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let at = 2;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    const length = be16(b, at + 2);
    if (length < 2) return null;
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof && at + 9 <= b.length) return { height: be16(b, at + 5), width: be16(b, at + 7) };
    if (marker === 0xda) return null;
    at += 2 + length;
  }
  return null;
}

function webpSize(b: Uint8Array): { width: number; height: number } | null {
  let at = 12;
  while (at + 8 <= b.length) {
    const fourcc = ascii(b, at, 4);
    const size = le32(b, at + 4);
    const data = at + 8;
    if (fourcc === "VP8X" && data + 10 <= b.length) return { width: le24(b, data + 4) + 1, height: le24(b, data + 7) + 1 };
    if (fourcc === "VP8 " && data + 10 <= b.length && b[data + 3] === 0x9d && b[data + 4] === 0x01 && b[data + 5] === 0x2a) {
      return { width: le16(b, data + 6) & 0x3fff, height: le16(b, data + 8) & 0x3fff };
    }
    if (fourcc === "VP8L" && data + 5 <= b.length && b[data] === 0x2f) {
      const bits = le32(b, data + 1);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    at = data + size + (size % 2);
  }
  return null;
}

/** عرض الصورة وارتفاعها من رأس الملف، أو null إن لم يُقرأ */
export function imageSize(bytes: Uint8Array, type: MediaType): { width: number; height: number } | null {
  if (type === "image/png") return bytes.length >= 24 && ascii(bytes, 12, 4) === "IHDR" ? { width: be32(bytes, 16), height: be32(bytes, 20) } : null;
  if (type === "image/jpeg") return jpegSize(bytes);
  return webpSize(bytes);
}

/* ───────────── حذف البيانات الوصفية ───────────── */

function keepJpegApp(b: Uint8Array, marker: number, data: number): boolean {
  if (marker === 0xe0) return true; // JFIF
  if (marker === 0xee) return true; // Adobe: يحدد تحويل الألوان
  if (marker === 0xe2) return ascii(b, data, 12) === "ICC_PROFILE\0"; // ملف الألوان فقط
  return false; // APP1 (EXIF وXMP) وAPP13 (IPTC) وبقية المقاطع
}

function stripJpeg(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return b;
    const marker = b[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(b.subarray(at, at + 2));
      at += 2;
      continue;
    }
    if (marker === 0xd9) {
      parts.push(b.subarray(at, at + 2));
      return concat(parts);
    }
    const length = be16(b, at + 2);
    if (length < 2 || at + 2 + length > b.length) return b;
    if (marker === 0xda) {
      // بداية بيانات الصورة: الباقي كما هو حتى النهاية
      parts.push(b.subarray(at));
      return concat(parts);
    }
    const drop = marker === 0xfe || (marker >= 0xe0 && marker <= 0xef && !keepJpegApp(b, marker, at + 4));
    if (!drop) parts.push(b.subarray(at, at + 2 + length));
    at += 2 + length;
  }
  return concat(parts);
}

const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function stripPng(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= b.length) {
    const length = be32(b, at);
    const type = ascii(b, at + 4, 4);
    const end = at + 12 + length;
    if (end > b.length) return b;
    if (!PNG_DROP.has(type)) parts.push(b.subarray(at, end));
    at = end;
    if (type === "IEND") break;
  }
  return concat(parts);
}

function stripWebp(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let at = 12;
  while (at + 8 <= b.length) {
    const fourcc = ascii(b, at, 4);
    const size = le32(b, at + 4);
    const end = at + 8 + size + (size % 2);
    if (at + 8 + size > b.length) return b;
    if (fourcc === "EXIF" || fourcc === "XMP ") {
      at = end;
      continue;
    }
    const chunk = b.slice(at, Math.min(end, b.length));
    // VP8X: تُطفأ علامتا EXIF (0x08) وXMP (0x04) بعد حذف مقطعيهما
    if (fourcc === "VP8X" && chunk.length > 8) chunk[8] &= ~(0x08 | 0x04);
    parts.push(chunk);
    at = end;
  }
  const body = concat(parts);
  const header = new Uint8Array(12);
  header.set(b.subarray(0, 12));
  const riffSize = body.length + 4;
  header[4] = riffSize & 0xff;
  header[5] = (riffSize >>> 8) & 0xff;
  header[6] = (riffSize >>> 16) & 0xff;
  header[7] = (riffSize >>> 24) & 0xff;
  return concat([header, body]);
}

/** الصورة نفسها بلا بياناتها الوصفية (EXIF والموقع وXMP والتعليقات). الملف غير المفهوم يرجع كما هو */
export function stripImageMetadata(bytes: Uint8Array, type: MediaType): Uint8Array {
  if (type === "image/jpeg") return stripJpeg(bytes);
  if (type === "image/png") return stripPng(bytes);
  return stripWebp(bytes);
}

/** هل بقي في الملف أثر لبيانات EXIF أو XMP؟ (للاختبار والفحص الأخير في الخادم) */
export function hasImageMetadata(bytes: Uint8Array, type: MediaType): boolean {
  const text = ascii(bytes, 0, Math.min(bytes.length, 1 << 20));
  if (type === "image/jpeg") return text.includes("Exif\0") || text.includes("http://ns.adobe.com/xap/");
  if (type === "image/png") return ["eXIf", "tEXt", "zTXt", "iTXt"].some((t) => text.includes(t));
  return text.includes("EXIF") || text.includes("XMP ");
}
