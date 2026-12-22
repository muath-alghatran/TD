"use server";
/**
 * Server Actions شاشات المحتوى في لوحة التحكم (برومت v3.0 §5.6، بصلاحية edit_content، واعتماد السياسات
 * للقائد). الترتيب في كل نداء (خطة v3.0 §8): تحقق zod، ثم الجلسة والصلاحية في الخادم، ثم الكتابة بجلسة
 * الموظف (RLS ومحفّزات القاعدة تحرس مرة ثانية: الاعتماد للقائد، والنسخة السابقة في content_versions)،
 * ثم revalidateContent بوسوم الجدول فيتحدث الموقع بلا نشر.
 */
import { unstable_rethrow } from "next/navigation";
import {
  approvePolicy,
  createFaq,
  deleteFaq,
  reorderFaq,
  restoreVersion,
  saveFaq,
  savePolicy,
  saveTemplate,
  saveTow,
  type FaqRow,
  type MessageTemplatesRow,
  type PoliciesRow,
  type TowRow,
} from "@/lib/db/admin/content";
import type { DataTag } from "@/lib/data/tags";
import { dbErrorText, toDbError } from "@/lib/db/errors";
import { revalidateContent } from "@/lib/db/revalidate";
import { requireLeader, requireStaff } from "@/lib/db/session";
import {
  approvePolicySchema,
  createFaqSchema,
  deleteFaqSchema,
  firstContentIssue,
  reorderFaqSchema,
  restoreVersionSchema,
  saveFaqSchema,
  savePolicySchema,
  saveTemplateSchema,
  towTextsSchema,
} from "@/lib/validation/admin/content";
import { z } from "zod";

export interface ContentActionFailure {
  ok: false;
  error: string;
  code: string;
  field?: string | null;
}
export type ContentActionResult<T extends object = Record<never, never>> = ({ ok: true } & T) | ContentActionFailure;

function invalid(error: z.ZodError): ContentActionFailure {
  const issue = firstContentIssue(error);
  return { ok: false, error: issue.message, code: "invalid_entry", field: issue.field };
}

function failure(scope: string, error: unknown): ContentActionFailure {
  unstable_rethrow(error);
  const e = toDbError(error);
  if (!["42501", "PT401", "PT404", "22023", "23505"].includes(e.code)) console.error(`[admin:content] ${scope}`, e.code, String(e.dbMessage));
  return { ok: false, error: dbErrorText(e), code: String(e.dbMessage) };
}

async function refreshSite(tags: readonly DataTag[]): Promise<void> {
  try {
    await revalidateContent(tags);
  } catch (error) {
    unstable_rethrow(error);
    // الكتابة تمت: الموقع يتجدد خلال 60 ثانية حتى لو تعذّر التحديث الفوري
    console.error("[admin:content] تعذّر تحديث الموقع", error instanceof Error ? error.message : error);
  }
}

type Faq = Pick<FaqRow, "id" | "scopes" | "q" | "a" | "sort">;
const faqView = (r: FaqRow): Faq => ({ id: r.id, scopes: r.scopes, q: r.q, a: r.a, sort: r.sort });

/* ───────────── الأسئلة الشائعة ───────────── */

export async function createFaqAction(input: unknown): Promise<ContentActionResult<{ faq: Faq }>> {
  const parsed = createFaqSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags, ...row } = await createFaq(db, parsed.data);
    await refreshSite(tags);
    return { ok: true, faq: faqView(row) };
  } catch (error) {
    return failure("createFaq", error);
  }
}

export async function saveFaqAction(input: unknown): Promise<ContentActionResult<{ faq: Faq }>> {
  const parsed = saveFaqSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags, ...row } = await saveFaq(db, parsed.data);
    await refreshSite(tags);
    return { ok: true, faq: faqView(row) };
  } catch (error) {
    return failure("saveFaq", error);
  }
}

export async function deleteFaqAction(input: unknown): Promise<ContentActionResult> {
  const parsed = deleteFaqSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags } = await deleteFaq(db, parsed.data.id);
    await refreshSite(tags);
    return { ok: true };
  } catch (error) {
    return failure("deleteFaq", error);
  }
}

/** تراجع الحذف: يرجع السؤال بمعرّفه وترتيبه كما كان (إدخال جديد في القاعدة يُسجَّل في النسخ) */
export async function undoDeleteFaqAction(input: unknown): Promise<ContentActionResult<{ faq: Faq }>> {
  const parsed = saveFaqSchema.extend({ sort: z.number().int().min(0).max(100000) }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const [row] = await db.upsert("faq", [{ id: parsed.data.id, scopes: parsed.data.scopes, q: parsed.data.q, a: parsed.data.a, sort: parsed.data.sort }], "id");
    await refreshSite(["content", "settings"]);
    return { ok: true, faq: faqView(row) };
  } catch (error) {
    return failure("undoDeleteFaq", error);
  }
}

export async function reorderFaqAction(input: unknown): Promise<ContentActionResult> {
  const parsed = reorderFaqSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags } = await reorderFaq(db, parsed.data.ids);
    await refreshSite(tags);
    return { ok: true };
  } catch (error) {
    return failure("reorderFaq", error);
  }
}

/* ───────────── نصوص السطحة ───────────── */

export async function saveTowAction(input: unknown): Promise<ContentActionResult<{ tow: TowRow }>> {
  const parsed = towTextsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags, ...tow } = await saveTow(db, parsed.data);
    await refreshSite(tags);
    return { ok: true, tow };
  } catch (error) {
    return failure("saveTow", error);
  }
}

/* ───────────── قوالب الرسائل ───────────── */

export async function saveTemplateAction(input: unknown): Promise<ContentActionResult<{ template: MessageTemplatesRow }>> {
  const parsed = saveTemplateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags, ...template } = await saveTemplate(db, parsed.data);
    await refreshSite(tags);
    return { ok: true, template };
  } catch (error) {
    return failure("saveTemplate", error);
  }
}

/* ───────────── السياسات ───────────── */

type PolicyView = Pick<PoliciesRow, "slug" | "title" | "body" | "status" | "version" | "approved_at" | "updated_at">;
const policyView = (r: PoliciesRow): PolicyView => ({ slug: r.slug, title: r.title, body: r.body, status: r.status, version: r.version, approved_at: r.approved_at, updated_at: r.updated_at });

/** حفظ المسودة: أي تغيير في العنوان أو النص يرفع النسخة ويرجع الحالة «مسودة» (الحارس في القاعدة) */
export async function savePolicyAction(input: unknown): Promise<ContentActionResult<{ policy: PolicyView }>> {
  const parsed = savePolicySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags, ...row } = await savePolicy(db, parsed.data);
    await refreshSite(tags);
    return { ok: true, policy: policyView(row) };
  } catch (error) {
    return failure("savePolicy", error);
  }
}

/** اعتماد السياسة: للقائد وحده (تطبيق التحقق). تختفي «مسودة» من صفحتها في الموقع بعد التحديث */
export async function approvePolicyAction(input: unknown): Promise<ContentActionResult<{ policy: PolicyView }>> {
  const parsed = approvePolicySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireLeader({ onFail: "throw" });
    const { tags, ...row } = await approvePolicy(db, parsed.data);
    await refreshSite(tags);
    return { ok: true, policy: policyView(row) };
  } catch (error) {
    return failure("approvePolicy", error);
  }
}

/* ───────────── استرجاع نسخة سابقة ───────────── */

export async function restoreVersionAction(input: unknown): Promise<ContentActionResult<{ table: string; key: string; deleted: boolean }>> {
  const parsed = restoreVersionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const { db } = await requireStaff("edit_content", { onFail: "throw" });
    const { tags, table, key, deleted } = await restoreVersion(db, parsed.data.version_id);
    await refreshSite(tags);
    return { ok: true, table, key, deleted };
  } catch (error) {
    return failure("restoreVersion", error);
  }
}

