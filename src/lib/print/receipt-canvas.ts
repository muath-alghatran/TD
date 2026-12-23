/**
 * رسم الإيصال على canvas (المتصفح فقط): خط النظام العربي المشكَّل، واتجاه يمين لليسار، ورمز QR من
 * مصفوفة مكتبة qrcode بوحدات صحيحة بلا تنعيم. يرجع بكسلات RGBA جاهزة لـtoMonochrome.
 */
import QRCode from "qrcode";
import { RECEIPT_WIDTHS, type ReceiptLine, type ReceiptPaper } from "./receipt";

const FONT = '"IBM Plex Sans Arabic", "Noto Sans Arabic", Tahoma, sans-serif';
const SIZES = { sm: 20, md: 25, lg: 31 } as const;
const MARGIN = 10;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export function drawReceipt(lines: readonly ReceiptLine[], paper: ReceiptPaper): { data: Uint8ClampedArray; width: number; height: number } {
  const width = RECEIPT_WIDTHS[paper];
  const inner = width - MARGIN * 2;
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("المتصفح لا يدعم الرسم");
  const qrSize = Math.min(inner, 260);

  // القياس: ارتفاع كل سطر بعد الالتفاف
  const plan: { line: ReceiptLine; rows: string[]; font: number; height: number }[] = [];
  for (const line of lines) {
    if (line.kind === "text") {
      const font = SIZES[line.size];
      measure.font = `${line.bold ? "bold " : ""}${font}px ${FONT}`;
      const rows = wrap(measure, line.text, inner);
      plan.push({ line, rows, font, height: rows.length * (font + 7) + 3 });
    } else if (line.kind === "pair") {
      const font = SIZES.md;
      measure.font = `${line.bold ? "bold " : ""}${font}px ${FONT}`;
      const labelRows = wrap(measure, line.label, inner - measure.measureText(line.value).width - 12);
      plan.push({ line, rows: labelRows, font, height: labelRows.length * (font + 7) + 3 });
    } else if (line.kind === "rule") plan.push({ line, rows: [], font: 0, height: 14 });
    else if (line.kind === "gap") plan.push({ line, rows: [], font: 0, height: line.dots });
    else plan.push({ line, rows: [], font: 0, height: qrSize + 8 });
  }
  const height = plan.reduce((n, p) => n + p.height, 0) + MARGIN * 2;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("المتصفح لا يدعم الرسم");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#000";
  ctx.strokeStyle = "#000";
  ctx.direction = "rtl";
  ctx.textBaseline = "top";

  let y = MARGIN;
  for (const { line, rows, font, height: h } of plan) {
    if (line.kind === "text") {
      ctx.font = `${line.bold ? "bold " : ""}${font}px ${FONT}`;
      ctx.textAlign = line.align === "center" ? "center" : "right";
      const x = line.align === "center" ? width / 2 : width - MARGIN;
      rows.forEach((r, i) => ctx.fillText(r, x, y + i * (font + 7)));
    } else if (line.kind === "pair") {
      ctx.font = `${line.bold ? "bold " : ""}${font}px ${FONT}`;
      ctx.textAlign = "right";
      rows.forEach((r, i) => ctx.fillText(r, width - MARGIN, y + i * (font + 7)));
      ctx.textAlign = "left";
      ctx.direction = "ltr";
      ctx.fillText(line.value, MARGIN, y);
      ctx.direction = "rtl";
    } else if (line.kind === "rule") {
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(MARGIN, y + 6);
      ctx.lineTo(width - MARGIN, y + 6);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (line.kind === "qr") {
      const qr = QRCode.create(line.value, { errorCorrectionLevel: "M" });
      const n = qr.modules.size;
      const quiet = 2;
      const unit = Math.max(1, Math.floor(qrSize / (n + quiet * 2)));
      const total = unit * (n + quiet * 2);
      const left = Math.round((width - total) / 2);
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.data[r * n + c]) ctx.fillRect(left + (c + quiet) * unit, y + 4 + (r + quiet) * unit, unit, unit);
    }
    y += h;
  }
  const image = ctx.getImageData(0, 0, width, height);
  return { data: image.data, width, height };
}
