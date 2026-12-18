/**
 * حذف بيانات الصورة في الخادم (الملحق ب 5.6): صيغة الملف من بايتاته، وأبعاده من رأسه، وحذف EXIF
 * (ومنه الموقع) وXMP والتعليقات من JPEG وPNG وWebP، والصورة نفسها تبقى كما هي.
 */
import { describe, expect, it } from "vitest";
import { hasImageMetadata, imageSize, sniffImage, stripImageMetadata } from "./metadata";

const enc = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const u8 = (...parts: (number[] | Uint8Array)[]) => Uint8Array.from(parts.flatMap((p) => Array.from(p)));
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const le24 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff];

function jpegSegment(marker: number, payload: number[]): number[] {
  return [0xff, marker, ...be16(payload.length + 2), ...payload];
}

/** JPEG صغير: JFIF، ثم EXIF فيه إحداثيات، وXMP، وتعليق، وملف ألوان، ثم الإطار والمسح */
function sampleJpeg(): Uint8Array {
  return u8(
    [0xff, 0xd8],
    jpegSegment(0xe0, [...enc("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    jpegSegment(0xe1, [...enc("Exif\0\0"), ...enc("GPS 24.7136N 46.6753E")]),
    jpegSegment(0xe1, [...enc("http://ns.adobe.com/xap/1.0/\0"), ...enc("<x:xmpmeta/>")]),
    jpegSegment(0xe2, [...enc("ICC_PROFILE\0"), 1, 1, 9, 9]),
    jpegSegment(0xed, [...enc("Photoshop 3.0\0"), 1, 2, 3]),
    jpegSegment(0xfe, enc("taken at home")),
    jpegSegment(0xdb, [0, ...Array.from({ length: 64 }, () => 1)]),
    jpegSegment(0xc0, [8, ...be16(480), ...be16(640), 1, 1, 0x11, 0]),
    jpegSegment(0xda, [1, 1, 0, 0, 0x3f, 0]),
    [0x12, 0x34, 0xff, 0x00, 0x56],
    [0xff, 0xd9],
  );
}

function pngChunk(type: string, data: number[]): number[] {
  return [...be32(data.length), ...enc(type), ...data, 0, 0, 0, 0];
}

function samplePng(): Uint8Array {
  return u8(
    [0x89, ...enc("PNG"), 0x0d, 0x0a, 0x1a, 0x0a],
    pngChunk("IHDR", [...be32(300), ...be32(200), 8, 6, 0, 0, 0]),
    pngChunk("tEXt", enc("Comment\0from my phone")),
    pngChunk("eXIf", [...enc("MM"), 0, 42, 1, 2, 3]),
    pngChunk("IDAT", [1, 2, 3, 4]),
    pngChunk("IEND", []),
  );
}

function webpChunk(fourcc: string, data: number[]): number[] {
  return [...enc(fourcc), ...le32(data.length), ...data, ...(data.length % 2 ? [0] : [])];
}

function sampleWebp(): Uint8Array {
  const body = [
    ...enc("WEBP"),
    ...webpChunk("VP8X", [0x08 | 0x04 | 0x10, 0, 0, 0, ...le24(1279), ...le24(719)]),
    ...webpChunk("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...[0x00, 0x05], ...[0xd0, 0x02], 7, 7, 7]),
    ...webpChunk("EXIF", [...enc("MM"), 0, 42, ...enc("GPS")]),
    ...webpChunk("XMP ", enc("<x:xmpmeta/>")),
  ];
  return u8(enc("RIFF"), le32(body.length), body);
}

describe("صيغة الصورة وأبعادها", () => {
  it("من البايتات لا من الاسم", () => {
    expect(sniffImage(sampleJpeg())).toBe("image/jpeg");
    expect(sniffImage(samplePng())).toBe("image/png");
    expect(sniffImage(sampleWebp())).toBe("image/webp");
    expect(sniffImage(u8(enc("GIF89a")))).toBeNull();
    expect(sniffImage(u8(enc("<svg")))).toBeNull();
  });

  it("الأبعاد من رأس الملف", () => {
    expect(imageSize(sampleJpeg(), "image/jpeg")).toEqual({ width: 640, height: 480 });
    expect(imageSize(samplePng(), "image/png")).toEqual({ width: 300, height: 200 });
    expect(imageSize(sampleWebp(), "image/webp")).toEqual({ width: 1280, height: 720 });
  });
});

describe("حذف البيانات الوصفية", () => {
  it("JPEG: يحذف EXIF وXMP وIPTC والتعليق، ويبقي JFIF وملف الألوان والإطار وبيانات الصورة", () => {
    const src = sampleJpeg();
    expect(hasImageMetadata(src, "image/jpeg")).toBe(true);
    const out = stripImageMetadata(src, "image/jpeg");
    const text = String.fromCharCode(...out);
    expect(hasImageMetadata(out, "image/jpeg")).toBe(false);
    expect(text).not.toContain("GPS");
    expect(text).not.toContain("taken at home");
    expect(text).not.toContain("Photoshop");
    expect(text).toContain("JFIF");
    expect(text).toContain("ICC_PROFILE");
    expect(imageSize(out, "image/jpeg")).toEqual({ width: 640, height: 480 });
    // بيانات الصورة بعد المسح كما هي حتى النهاية
    expect(Array.from(out.slice(-7))).toEqual([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]);
  });

  it("PNG: يحذف eXIf والنصوص، ويبقي IHDR وIDAT وIEND", () => {
    const out = stripImageMetadata(samplePng(), "image/png");
    const text = String.fromCharCode(...out);
    expect(hasImageMetadata(out, "image/png")).toBe(false);
    expect(text).not.toContain("my phone");
    expect(text).toContain("IHDR");
    expect(text).toContain("IDAT");
    expect(text.endsWith("IEND\0\0\0\0")).toBe(true);
    expect(imageSize(out, "image/png")).toEqual({ width: 300, height: 200 });
  });

  it("WebP: يحذف EXIF وXMP، ويطفئ علامتيهما في VP8X، ويصحح طول RIFF", () => {
    const out = stripImageMetadata(sampleWebp(), "image/webp");
    const text = String.fromCharCode(...out);
    expect(hasImageMetadata(out, "image/webp")).toBe(false);
    expect(text).toContain("VP8X");
    expect(text).toContain("VP8 ");
    // علامة الشفافية (0x10) باقية، وEXIF وXMP مطفأتان
    expect(out[20]).toBe(0x10);
    const riff = out[4] | (out[5] << 8) | (out[6] << 16) | (out[7] << 24);
    expect(riff).toBe(out.length - 8);
    expect(imageSize(out, "image/webp")).toEqual({ width: 1280, height: 720 });
  });

  it("الصورة بلا بيانات وصفية تبقى بنفس بايتاتها", () => {
    const clean = stripImageMetadata(sampleJpeg(), "image/jpeg");
    expect(Array.from(stripImageMetadata(clean, "image/jpeg"))).toEqual(Array.from(clean));
  });
});
