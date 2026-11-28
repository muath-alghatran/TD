import { MESSAGE_TEMPLATES, PAYMENT_TYPE_LABELS, type MessageKey, type MessageTemplateRow, type MessageVariable } from "@/data/messages";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { MessageKey, MessageTemplateRow, MessageVariable } from "@/data/messages";
export { PAYMENT_TYPE_LABELS };

export const listMessageTemplates = defineReader("listMessageTemplates", TAGS.content, (): MessageTemplateRow[] => [
  ...MESSAGE_TEMPLATES,
]);

/** يعبّي متغيرات القالب؛ المتغير الناقص يبقى ظاهراً «{date}» حتى ينتبه له المشرف قبل الإرسال */
export function fillTemplate(body: string, values: Partial<Record<MessageVariable, string>>): string {
  return body.replace(/\{(\w+)\}/g, (match, name: string) => values[name as MessageVariable] ?? match);
}

export function findTemplate(templates: readonly MessageTemplateRow[], key: MessageKey): MessageTemplateRow | undefined {
  return templates.find((t) => t.key === key);
}
