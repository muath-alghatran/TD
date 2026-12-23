/**
 * ترميز الطباعة الحرارية ESC/POS (برومت v3.0 §5.8 والملحق ب 5.5): العربي لا تشكّله أغلب الطابعات، فنرسم
 * الإيصال على canvas ونرسله صورة نقطية بأمر GS v 0 فيطبع كما رأيناه على أي طابعة. دوال صافية بلا
 * متصفح (تعمل في اختبار الوحدة): من بكسلات RGBA إلى بتات أبيض وأسود، ثم إلى أوامر الطابعة.
 */

/** صورة أحادية: كل صف عرضه ceil(width/8) بايتاً، والبت 1 = نقطة سوداء، والأيسر هو الأعلى وزناً */
export interface MonoBitmap {
  width: number;
  height: number;
  bytes: Uint8Array;
}

export const bytesPerRow = (width: number): number => Math.ceil(width / 8);

/**
 * من RGBA إلى أحادي: الشفاف يُعدّ أبيض (الورقة)، والسطوع بوزن العين، وما دون العتبة أسود.
 * العتبة 160 تجعل الخط الرفيع أثخن قليلاً على الطابعات الحرارية الباهتة.
 */
export function toMonochrome(rgba: ArrayLike<number>, width: number, height: number, threshold = 160): MonoBitmap {
  if (rgba.length < width * height * 4) throw new Error("حجم البكسلات لا يطابق الأبعاد");
  const stride = bytesPerRow(width);
  const bytes = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3] / 255;
      const lum = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) * a + 255 * (1 - a);
      if (lum < threshold) bytes[y * stride + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return { width, height, bytes };
}

/** GS v 0 m xL xH yL yH d…: صورة نقطية بعرض بايتات الصف وعدد الصفوف */
export function encodeRasterStrip(bitmap: MonoBitmap, startRow: number, rows: number): Uint8Array {
  const stride = bytesPerRow(bitmap.width);
  const count = Math.min(rows, bitmap.height - startRow);
  if (count <= 0) return new Uint8Array(0);
  if (stride > 0xffff || count > 0xffff) throw new Error("الصورة أكبر مما تقبله الطابعة");
  const out = new Uint8Array(8 + stride * count);
  out.set([0x1d, 0x76, 0x30, 0x00, stride & 0xff, stride >> 8, count & 0xff, count >> 8], 0);
  out.set(bitmap.bytes.subarray(startRow * stride, (startRow + count) * stride), 8);
  return out;
}

export interface PrintJobOptions {
  /** ارتفاع الشريحة الواحدة بالصفوف (الطابعات الصغيرة تفقد ما يزيد على ذاكرتها) */
  stripRows?: number;
  /** أسطر فراغ بعد الإيصال ليخرج من فتحة القص */
  feedLines?: number;
  /** قص الورق (GS V 66 0) */
  cut?: boolean;
}

/** ESC @ (تهيئة)، ثم شرائح الصورة، ثم تغذية الورق والقص */
export function buildPrintJob(bitmap: MonoBitmap, { stripRows = 128, feedLines = 4, cut = true }: PrintJobOptions = {}): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([0x1b, 0x40])];
  for (let row = 0; row < bitmap.height; row += stripRows) parts.push(encodeRasterStrip(bitmap, row, stripRows));
  parts.push(new Uint8Array([0x1b, 0x64, Math.max(0, Math.min(255, feedLines))]));
  if (cut) parts.push(new Uint8Array([0x1d, 0x56, 0x42, 0x00]));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** قطع الإرسال لبلوتوث (الخاصية تقبل نحو 20 إلى 512 بايتاً في الكتابة الواحدة) */
export function chunkBytes(bytes: Uint8Array, size = 100): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytes.subarray(i, i + size));
  return out;
}
