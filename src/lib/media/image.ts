/**
 * تجهيز الصورة في المتصفح قبل رفعها (برومت v3.0 §3، والملحق ب 5.2 و5.6): تُفك الصورة وتُعاد رسمها على
 * لوحة رسم بأطول ضلع 1600، فتسقط كل بياناتها المخفية (EXIF ومنها الموقع، وXMP)، ثم تُضغط WebP (أو JPEG
 * في المتصفح الذي لا يكتب WebP) لما دون حد الرفع. والاتجاه من EXIF يُطبَّق قبل الرسم فلا تنقلب الصورة.
 *
 * crop: شريط من ارتفاع الصورة (من 0 إلى 1) — صورة الاستمارة تُقص على سطر رقم الهيكل فلا يُرفع الباقي.
 * للمتصفح فقط (DOM)، ويُنادى من حدث لا أثناء العرض.
 */
import { MAX_IMAGE_SIDE, MAX_UPLOAD_BYTES, MEDIA_MESSAGES, type MediaType } from "./types";

export interface CropBand {
  /** بداية الشريط من أعلى الصورة: 0 إلى 1 */
  top: number;
  /** نهايته: أكبر من البداية، إلى 1 */
  bottom: number;
}

export interface PrepareOptions {
  maxSide?: number;
  maxBytes?: number;
  crop?: CropBand | null;
}

export interface PreparedImage {
  blob: Blob;
  type: MediaType;
  width: number;
  height: number;
}

/** خطأ برسالة جاهزة للعميل */
export class MediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaError";
  }
}

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // متصفح لا يفك هذه الصيغة بهذه الطريقة: نجرّب عنصر الصورة
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new MediaError(MEDIA_MESSAGES.decode);
  }
}

type Surface = { draw: (d: Decoded, sx: number, sy: number, sw: number, sh: number) => void; encode: (type: MediaType, quality: number) => Promise<Blob | null> };

function surface(width: number, height: number): Surface {
  if (typeof OffscreenCanvas === "function") {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new MediaError(MEDIA_MESSAGES.decode);
    return {
      draw: (d, sx, sy, sw, sh) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(d.source, sx, sy, sw, sh, 0, 0, width, height);
      },
      encode: async (type, quality) => {
        try {
          return await canvas.convertToBlob({ type, quality });
        } catch {
          return null;
        }
      },
    };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new MediaError(MEDIA_MESSAGES.decode);
  return {
    draw: (d, sx, sy, sw, sh) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(d.source, sx, sy, sw, sh, 0, 0, width, height);
    },
    encode: (type, quality) => new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality)),
  };
}

/** WebP، وإلا JPEG للمتصفح الذي يرجع PNG بدل WebP (سفاري الأقدم) */
async function encode(s: Surface, quality: number): Promise<{ blob: Blob; type: MediaType } | null> {
  const webp = await s.encode("image/webp", quality);
  if (webp && webp.type === "image/webp") return { blob: webp, type: "image/webp" };
  const jpeg = await s.encode("image/jpeg", quality);
  return jpeg ? { blob: jpeg, type: "image/jpeg" } : null;
}

function clampBand(crop: CropBand | null | undefined): CropBand {
  if (!crop) return { top: 0, bottom: 1 };
  const top = Math.min(Math.max(0, crop.top), 0.98);
  const bottom = Math.max(Math.min(1, crop.bottom), top + 0.02);
  return { top, bottom };
}

/** درجات الضغط: الجودة ثم المقاس، حتى تنزل الصورة تحت الحد */
const STEPS: readonly { scale: number; quality: number }[] = [
  { scale: 1, quality: 0.82 },
  { scale: 1, quality: 0.7 },
  { scale: 0.8, quality: 0.7 },
  { scale: 0.62, quality: 0.66 },
  { scale: 0.45, quality: 0.6 },
];

/** يفك الصورة ويقصها ويعيد رسمها ويضغطها — والناتج بلا بيانات مخفية */
export async function prepareImage(file: Blob, options: PrepareOptions = {}): Promise<PreparedImage> {
  if (!file || file.size === 0) throw new MediaError(MEDIA_MESSAGES.empty);
  if (file.type && !file.type.startsWith("image/")) throw new MediaError(MEDIA_MESSAGES.type);
  const maxSide = options.maxSide ?? MAX_IMAGE_SIDE;
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  const decoded = await decode(file);
  try {
    const band = clampBand(options.crop);
    const sy = Math.round(band.top * decoded.height);
    const sh = Math.max(1, Math.round((band.bottom - band.top) * decoded.height));
    const sw = decoded.width;
    const fit = Math.min(1, maxSide / Math.max(sw, sh));
    for (const step of STEPS) {
      const width = Math.max(1, Math.round(sw * fit * step.scale));
      const height = Math.max(1, Math.round(sh * fit * step.scale));
      const s = surface(width, height);
      s.draw(decoded, 0, sy, sw, sh);
      const out = await encode(s, step.quality);
      if (out && out.blob.size <= maxBytes) return { ...out, width, height };
    }
    throw new MediaError(MEDIA_MESSAGES.size);
  } finally {
    decoded.close();
  }
}
