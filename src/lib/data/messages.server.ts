import "server-only";
import type { MessageTemplateRow } from "@/data/messages";
import { readStaffTable } from "@/lib/db/content";
import { defineReader } from "./define";
import { TAGS } from "./tags";

/** قوالب الرسائل للموظفين (RLS) بجلسة الطلب، ومن لا يراها يأخذ قوالب البذرة */
export const listMessageTemplates = defineReader("listMessageTemplates", TAGS.content, async (): Promise<MessageTemplateRow[]> =>
  (await readStaffTable("message_templates", { columns: ["key", "name", "body"], order: [{ column: "sort" }, { column: "key" }] })) as unknown as MessageTemplateRow[],
);
