/**
 * قوالب الرسائل: الأنواع والدوال الصافية (آمنة لمكوّنات العميل). القراءة في messages.server.ts.
 */
import { PAYMENT_TYPE_LABELS, type MessageKey, type MessageTemplateRow, type MessageVariable } from "@/data/messages";

export type { MessageKey, MessageTemplateRow, MessageVariable } from "@/data/messages";
export { PAYMENT_TYPE_LABELS };

/** يعبّي متغيرات القالب؛ المتغير الناقص يبقى ظاهراً «{date}» حتى ينتبه له المشرف قبل الإرسال */
export function fillTemplate(body: string, values: Partial<Record<MessageVariable, string>>): string {
  return body.replace(/\{(\w+)\}/g, (match, name: string) => values[name as MessageVariable] ?? match);
}

export function findTemplate(templates: readonly MessageTemplateRow[], key: MessageKey): MessageTemplateRow | undefined {
  return templates.find((t) => t.key === key);
}
