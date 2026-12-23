import "server-only";
/**
 * تحديث الموقع بعد تعديل اللوحة (البرومت §6، والخطة §8): revalidateTag(tag, "max") في المشروع نفسه، ثم
 * POST إلى SITE_REVALIDATE_URL (مسار /api/revalidate في مشروع الموقع) بالسر REVALIDATE_SECRET إن وُجدا،
 * وإلا يتجدد الموقع خلال 60 ثانية (مدة تخزين القراءات العامة). الوسوم من TAGS فقط.
 * يُنادى من Server Action أو Route Handler (قيد revalidateTag في Next).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { isDataTag, type DataTag } from "@/lib/data/tags";

export interface RevalidateResult {
  tags: DataTag[];
  /** sent: وصل مشروع الموقع، skipped: لا رابط أو لا سر، failed: لم يصل (يتجدد خلال 60 ثانية) */
  remote: "sent" | "skipped" | "failed";
}

/** الوسوم الصحيحة بلا تكرار، وغيرها يُتجاهل */
export function validTags(tags: readonly unknown[]): DataTag[] {
  return [...new Set(tags.filter(isDataTag))];
}

export async function revalidateContent(tags: readonly DataTag[]): Promise<RevalidateResult> {
  const list = validTags(tags);
  for (const tag of list) revalidateTag(tag, "max");
  const url = process.env.SITE_REVALIDATE_URL?.trim();
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!url || !secret || list.length === 0) return { tags: list, remote: "skipped" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify({ tags: list }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return { tags: list, remote: res.ok ? "sent" : "failed" };
  } catch {
    return { tags: list, remote: "failed" };
  }
}

/** مقارنة ثابتة الزمن (بصمة sha256 للطرفين فيتساوى الطول) */
export function secretMatches(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b) && given.length === expected.length;
}

export type RevalidateCheck = { ok: true; tags: DataTag[] } | { ok: false; status: 400 | 401 | 404; error: string };

/** فحص طلب /api/revalidate: السر في Authorization: Bearer، والجسم { tags: [...] } من TAGS فقط */
export function checkRevalidateRequest(input: { authorization: string | null; body: unknown; secret: string | undefined }): RevalidateCheck {
  const secret = input.secret?.trim();
  if (!secret) return { ok: false, status: 404, error: "disabled" };
  const header = input.authorization ?? "";
  const given = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!given || !secretMatches(given, secret)) return { ok: false, status: 401, error: "unauthorized" };
  const raw = (input.body as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 20) return { ok: false, status: 400, error: "tags_required" };
  const tags = validTags(raw);
  if (tags.length !== new Set(raw).size) return { ok: false, status: 400, error: "unknown_tag" };
  return { ok: true, tags };
}
