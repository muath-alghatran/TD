import { describe, expect, it } from "vitest";
import { buildPrintJob, bytesPerRow, chunkBytes, encodeRasterStrip, toMonochrome } from "./escpos";

/** RGBA من نص: «#» أسود، «.» أبيض، «-» شفاف */
function rgbaOf(rows: string[]): { data: Uint8Array; width: number; height: number } {
  const width = rows[0].length;
  const data = new Uint8Array(width * rows.length * 4);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      const i = (y * width + x) * 4;
      const v = c === "#" ? 0 : 255;
      data.set([v, v, v, c === "-" ? 0 : 255], i);
    }),
  );
  return { data, width, height: rows.length };
}

describe("الصورة الأحادية", () => {
  it("البت الأعلى للبكسل الأيسر، والصف يُحشى لبايت كامل", () => {
    const { data, width, height } = rgbaOf(["#.......#", "........."]);
    expect(bytesPerRow(width)).toBe(2);
    const m = toMonochrome(data, width, height);
    expect([...m.bytes]).toEqual([0b10000000, 0b10000000, 0, 0]);
  });
  it("الشفاف أبيض والرمادي الفاتح أبيض", () => {
    const m = toMonochrome(rgbaOf(["-#"]).data, 2, 1);
    expect(m.bytes[0]).toBe(0b01000000);
    expect(() => toMonochrome(new Uint8Array(3), 2, 1)).toThrow();
  });
});

describe("أوامر الطابعة", () => {
  const m = toMonochrome(rgbaOf(["#.#.#.#.#", "#########", "........."]).data, 9, 3);
  it("GS v 0 برأس صحيح وبيانات الصفوف", () => {
    const strip = encodeRasterStrip(m, 0, 2);
    expect([...strip.slice(0, 8)]).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 2, 0]);
    expect(strip.length).toBe(8 + 4);
    expect(strip[8]).toBe(0b10101010);
    expect(encodeRasterStrip(m, 3, 2).length).toBe(0);
  });
  it("المهمة: تهيئة، شرائح بحجم محدد، تغذية، قص", () => {
    const job = buildPrintJob(m, { stripRows: 2, feedLines: 3 });
    expect([...job.slice(0, 2)]).toEqual([0x1b, 0x40]);
    // شريحتان: صفان ثم صف واحد
    const first = 2;
    expect(job[first + 6]).toBe(2);
    const second = first + 8 + 4;
    expect(job[second + 6]).toBe(1);
    expect([...job.slice(-7)]).toEqual([0x1b, 0x64, 3, 0x1d, 0x56, 0x42, 0x00]);
    expect(buildPrintJob(m, { stripRows: 2, feedLines: 3, cut: false }).length).toBe(job.length - 4);
  });
  it("القطع", () => {
    expect(chunkBytes(new Uint8Array(250), 100).map((c) => c.length)).toEqual([100, 100, 50]);
  });
});
