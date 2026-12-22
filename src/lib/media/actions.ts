"use server";
/**
 * رفع صورة (Server Action): تحقق zod للنوع والوصف، ثم الجلسة (العميل لأنواعه الأربعة، والموظف لكل
 * الأنواع وتقرر RLS وسياسات الحاويات)، ثم حد المحاولات للعميل، ثم صيغة الملف من بايتاته وحذف ما بقي من
 * بياناته المخفية في الخادم (الملحق ب 5.6)، ثم الحفظ في حاويته الخاصة وصف media.
 */
import { headers } from "next/headers";
import { z } from "zod";
import { dbDriver } from "@/lib/db/driver";
import { dbErrorText } from "@/lib/db/errors";
import { sessionExecutor } from "@/lib/db/exec";
import { getSession } from "@/lib/db/session";
import { clientIp, isLocalIp } from "@/lib/rate-limit";
import { serverRateLimiter } from "@/lib/rate-limit.server";
import { imageSize, sniffImage, stripImageMetadata } from "./metadata";
import { storeMedia } from "./store";
import { isCustomerMediaKind, mayUploadKind, MAX_UPLOAD_BYTES, MEDIA_KINDS, MEDIA_MESSAGES, type UploadMediaResult } from "./types";

const uploadSchema = z.object({
  kind: z.enum(MEDIA_KINDS),
  alt: z
    .string({ error: MEDIA_MESSAGES.alt })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .refine((v) => v.length >= 1 && v.length <= 200, { error: MEDIA_MESSAGES.alt }),
});

export async function uploadMediaAction(form: FormData): Promise<UploadMediaResult> {
  const parsed = uploadSchema.safeParse({ kind: form.get("kind"), alt: form.get("alt") ?? "" });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? MEDIA_MESSAGES.failed };
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) return { ok: false, error: MEDIA_MESSAGES.empty };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: MEDIA_MESSAGES.size };

  const session = await getSession();
  if (session.kind === "anon") return { ok: false, error: MEDIA_MESSAGES.login };
  const { kind, alt } = parsed.data;
  if (session.kind === "customer" && !isCustomerMediaKind(kind)) return { ok: false, error: MEDIA_MESSAGES.failed };
  // الموظف بجلسة جاهزة وبصلاحية النوع (والقاعدة تفحص من جديد في سياسة media_insert)
  if (session.kind === "staff" && (session.staff.gate !== "ok" || !mayUploadKind(kind, session.staff.permissions))) {
    return { ok: false, error: MEDIA_MESSAGES.failed };
  }

  try {
    const db = await sessionExecutor();
    if (session.kind === "customer" && dbDriver() === "supabase" && !isLocalIp(clientIp(await headers()))) {
      const allowed = await serverRateLimiter().allow("public_form", `media:${session.actor.sub}`);
      if (!allowed) return { ok: false, error: dbErrorText({ message: "rate_limited", code: "PT429" }) };
    }
    const raw = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(raw);
    if (!type) return { ok: false, error: MEDIA_MESSAGES.type };
    const bytes = stripImageMetadata(raw, type);
    const size = imageSize(bytes, type);
    if (!size || size.width < 1 || size.height < 1) return { ok: false, error: MEDIA_MESSAGES.decode };
    const row = await storeMedia({ db, uploaderId: session.actor.sub, kind, alt, bytes, type, width: size.width, height: size.height });
    return { ok: true, id: row.id, width: size.width, height: size.height, bytes: bytes.length, type };
  } catch (error) {
    console.error("[media] تعذّر حفظ الصورة", error instanceof Error ? error.message : error);
    return { ok: false, error: dbErrorText(error) };
  }
}
