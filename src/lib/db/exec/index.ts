import "server-only";
/**
 * الطريق الوحيد لكود الموقع واللوحة إلى القاعدة (الخطة §8): يختار التنفيذ حسب dbDriver().
 * - sessionExecutor(): بجلسة الطلب الحالي (كوكيز Supabase، أو الجلسة المحلية الموقّعة)، فتسري RLS.
 * - publicExecutor(tags?): زائر (anon). في Supabase القراءة بالوسوم مخزنة حتى revalidateTag أو 60 ثانية،
 *   وبلا وسوم بلا تخزين (صفحات الرمز والقراءات الحية).
 * - serviceExecutor(): المفتاح السري (service_role) — للاستعمالات المحددة فقط، لا لمسارات المستخدم.
 * - localExecutorFor(actor): القاعدة المحلية بدور بعينه (للاختبارات وللدخول المحلي).
 */
import { unstable_rethrow } from "next/navigation";
import type { DataTag } from "@/lib/data/tags";
import { dbDriver } from "../driver";
import { readLocalActor } from "../local/session-cookie";
import { adminClient, publicClient, serverClient } from "../supabase/clients";
import { createLocalExecutor } from "./local";
import { createSupabaseExecutor, type SupabaseLike } from "./supabase";
import type { Aal, Actor, Executor } from "./types";

export * from "./types";

const ANON: Actor = { role: "anon" };

/** مطالبات جلسة Supabase الموثّقة (getClaims يتحقق من التوقيع)، أو زائر */
async function supabaseActor(client: Awaited<ReturnType<typeof serverClient>>): Promise<Actor> {
  try {
    const { data } = await client.auth.getClaims();
    const claims = data?.claims as Record<string, unknown> | undefined;
    if (!claims || claims.role !== "authenticated" || typeof claims.sub !== "string") return ANON;
    const aal: Aal = claims.aal === "aal2" ? "aal2" : "aal1";
    return {
      role: "authenticated",
      sub: claims.sub,
      aal,
      ...(typeof claims.iat === "number" ? { iat: claims.iat } : {}),
      ...(typeof claims.session_id === "string" ? { session_id: claims.session_id } : {}),
      ...(typeof claims.phone === "string" && claims.phone ? { phone: claims.phone } : {}),
      ...(typeof claims.email === "string" && claims.email ? { email: claims.email } : {}),
    };
  } catch (error) {
    unstable_rethrow(error);
    return ANON;
  }
}

/** بجلسة الطلب الحالي (يقرأ الكوكيز، فالصفحة التي تناديه ديناميكية) */
export async function sessionExecutor(): Promise<Executor> {
  if (dbDriver() === "local") return createLocalExecutor(await readLocalActor());
  const client = await serverClient();
  return createSupabaseExecutor(client as unknown as SupabaseLike, await supabaseActor(client));
}

/** زائر. الوسوم لقراءات المحتوى العام المخزنة في Supabase، والمحلي يتجاهلها */
export function publicExecutor(tags?: readonly DataTag[]): Executor {
  if (dbDriver() === "local") return createLocalExecutor(ANON);
  return createSupabaseExecutor(publicClient(tags ?? []) as unknown as SupabaseLike, ANON);
}

/** المفتاح السري — يتجاوز RLS. لا يُستعمل في مسارات العميل ولا المشرف */
export function serviceExecutor(): Executor {
  const actor: Actor = { role: "service_role" };
  if (dbDriver() === "local") return createLocalExecutor(actor);
  return createSupabaseExecutor(adminClient() as unknown as SupabaseLike, actor);
}

/** القاعدة المحلية بدور بعينه — للاختبارات، وللدخول المحلي قبل كتابة الجلسة */
export function localExecutorFor(actor: Actor): Executor {
  return createLocalExecutor(actor);
}
