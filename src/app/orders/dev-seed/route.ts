/**
 * بذر طلب اختبار (e2e فقط): POST { scenario } من عميل داخل برقم اختبار على القاعدة المحلية. يرجع 404 في Supabase
 * وعلى Vercel ولأي رقم غير أرقام الاختبار، فلا أثر له خارج بيئة التطوير والاختبار.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { deliverShipped, devSeedAllowed, seedOrder } from "@/lib/db/orders/dev-seed";
import { getSession } from "@/lib/db/session";

export const dynamic = "force-dynamic";

const body = z.discriminatedUnion("scenario", [
  z.object({ scenario: z.enum(["delivered_booking", "delivered_pickup", "shipped_two_cartons", "awaiting_vin", "requested_pickup"]) }),
  z.object({ scenario: z.literal("deliver"), request: z.uuid() }),
]);

export async function POST(request: Request) {
  const session = await getSession();
  if (session.kind !== "customer" || !devSeedAllowed(session.customer.phone)) return new NextResponse(null, { status: 404 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "scenario" }, { status: 400 });
  try {
    if (parsed.data.scenario === "deliver") {
      await deliverShipped(parsed.data.request);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json(await seedOrder(parsed.data.scenario, { id: session.customer.id, name: session.customer.name ?? "عميل اختبار" }));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "failed" }, { status: 500 });
  }
}
