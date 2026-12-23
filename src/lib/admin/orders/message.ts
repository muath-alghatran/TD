/**
 * رسالة واتساب بعد الاعتماد (برومت v3.0 §5.3 والملحق ب 9.3 و11): تُبنى من قالب message_templates
 * (approved_online أو approved_cash) ثم يُلحق بها ما يجعلها كاملة: البنود بأسعارها، والمحذوف (لم تتوفر)
 * بالمجموع الجديد، ورسم الشحن، والإجمالي، والوعد بمصدره وتاريخه، وسطر ساعة القطع، ورابطا سياستي الشحن
 * والاسترجاع، والسطر الثابت في رسائل الدفع. دوال صافية: المبالغ بالهللة وتُكتب بالريال بأرقام لاتينية.
 * رابط wa.me لرقم العميل (لا رقم المركز: buildWhatsAppLink في src/lib/whatsapp-checkout.ts يفتح رقم المركز).
 */
import type { MessageKey } from "@/data/messages";
import { fillTemplate, PAYMENT_TYPE_LABELS } from "@/lib/data/messages";
import type { PaymentType } from "@/lib/domain/types";
import { formatSar } from "@/lib/money";
import { FIXED_PAYMENT_LINE } from "./templates";

export interface MessageItem {
  label: string;
  quantity: number;
  /** بالهللة */
  unit_price: number | null;
  /** «وكالة» أو «درجة أولى» */
  grade_name?: string | null;
}

export interface ApprovalMessageInput {
  /** نص القالب من message_templates */
  templateBody: string;
  name: string;
  service: string;
  payment_type: PaymentType;
  /** المبلغ المطلوب الآن بالهللة */
  amount: number;
  /** إجمالي الطلب بالهللة */
  total: number | null;
  /** موعد الطلب «YYYY-MM-DD» و«HH:MM» لما يُعمل في المركز */
  date: string | null;
  time: string | null;
  items: readonly MessageItem[];
  /** بنود حُذفت (لم تتوفر) */
  removed?: readonly string[];
  shipping_fee?: number | null;
  discount?: number | null;
  /** سطر الوعد (promiseLines) */
  promiseLine?: string | null;
  /** سطر ساعة القطع (promiseLines) */
  cutoffLine?: string | null;
  /** «حائل» أو «الرياض» */
  originName?: string | null;
  /** رابط الموقع بلا / في آخره */
  siteUrl: string;
}

export function templateKeyFor(
  paymentType: PaymentType,
): Extract<MessageKey, "approved_online" | "approved_cash"> {
  return paymentType === "cash" ? "approved_cash" : "approved_online";
}

/** «350 ر.س» */
export function sar(halalas: number): string {
  return `${formatSar(halalas)} ر.س`;
}

function itemLine(item: MessageItem): string {
  const grade = item.grade_name ? ` (${item.grade_name})` : "";
  const qty = item.quantity > 1 ? ` × ${item.quantity}` : "";
  const price =
    item.unit_price == null
      ? "السعر بعد التأكيد"
      : sar(item.unit_price * item.quantity);
  return `- ${item.label}${grade}${qty}: ${price}`;
}

/** رابط سياستي الشحن والاسترجاع */
export function policyLinks(siteUrl: string): {
  shipping: string;
  returns: string;
} {
  const base = siteUrl.replace(/\/$/, "");
  return { shipping: `${base}/shipping-policy`, returns: `${base}/returns` };
}

/** نص الرسالة كاملاً بعد الاعتماد */
export function composeApprovalMessage(input: ApprovalMessageInput): string {
  const head = fillTemplate(input.templateBody, {
    name: input.name,
    service: input.service,
    date: input.date ?? "{date}",
    time: input.time ?? "{time}",
    amount: formatSar(input.amount),
    paymentType: PAYMENT_TYPE_LABELS[input.payment_type],
  });
  const lines: string[] = [head];

  if (input.items.length > 0) {
    lines.push("", "تفاصيل الطلب:", ...input.items.map(itemLine));
  }
  if (input.removed && input.removed.length > 0) {
    lines.push("", `ما توفر وحذفناه من الطلب: ${input.removed.join("، ")}.`);
  }
  if (input.shipping_fee != null && input.shipping_fee > 0)
    lines.push(`- رسوم الشحن: ${sar(input.shipping_fee)}`);
  if (input.discount != null && input.discount > 0)
    lines.push(`- خصم: ${sar(input.discount)}-`);
  if (input.total != null)
    lines.push(
      `الإجمالي: ${sar(input.total)}${input.removed && input.removed.length > 0 ? " (بعد حذف ما لم يتوفر)" : ""}`,
    );

  const extra = [
    input.originName ? `مصدر القطع: ${input.originName}.` : null,
    input.promiseLine,
    input.cutoffLine,
  ].filter((l): l is string => !!l);
  if (extra.length > 0) lines.push("", ...extra);

  const links = policyLinks(input.siteUrl);
  lines.push(
    "",
    `سياسة الشحن: ${links.shipping}`,
    `سياسة الاسترجاع: ${links.returns}`,
  );
  if (input.payment_type !== "cash") lines.push("", FIXED_PAYMENT_LINE);
  return lines.join("\n");
}

/** 05xxxxxxxx أو 9665xxxxxxxx أو +9665xxxxxxxx ← 9665xxxxxxxx (أرقام لاتينية) */
export function customerWhatsAppNumber(phone: string): string {
  const digits = phone
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "");
  if (digits.startsWith("966")) return digits;
  return `966${digits.replace(/^0+/, "")}`;
}

/** رابط wa.me لرقم العميل ورسالة جاهزة */
export function customerWhatsAppLink(phone: string, message: string): string {
  return `https://wa.me/${customerWhatsAppNumber(phone)}?text=${encodeURIComponent(message)}`;
}

/** تلميح اللوحة: wa.me يرسل من الحساب المفتوح على الجهاز */
export const OFFICIAL_ACCOUNT_HINT =
  "أرسل الرسائل من حساب الأعمال الرسمي للمركز، لأن واتساب يرسل من الحساب المفتوح على هذا الجهاز.";
