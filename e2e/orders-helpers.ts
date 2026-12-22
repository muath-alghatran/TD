import { expect, type Page } from "@playwright/test";

/**
 * بذر طلب اختبار على القاعدة المحلية (src/app/orders/dev-seed/route.ts): العميل لازم يكون داخلاً برقم اختبار.
 * على رابط معاينة بقاعدة Supabase يرجع المسار 404، فتتخطى الاختبارات التي تعتمد عليه.
 */
export type SeedScenario = "delivered_booking" | "delivered_pickup" | "shipped_two_cartons" | "awaiting_vin" | "requested_pickup";

export async function seedOrder(page: Page, scenario: SeedScenario): Promise<{ id: string; code: string; stage: string }> {
  const res = await page.request.post("/orders/dev-seed", { data: { scenario } });
  expect(res.status(), `بذر ${scenario}: ${await res.text()}`).toBe(200);
  return (await res.json()) as { id: string; code: string; stage: string };
}

/** ينقل طلباً مشحوناً إلى «تم التسليم» ويصدر فاتورته (يفعله المشرف من اللوحة في الواقع) */
export async function deliverSeeded(page: Page, request: string): Promise<void> {
  const res = await page.request.post("/orders/dev-seed", { data: { scenario: "deliver", request } });
  expect(res.status()).toBe(200);
}

/** هل البذر متاح؟ (القاعدة المحلية فقط) */
export async function seedAvailable(page: Page): Promise<boolean> {
  const res = await page.request.post("/orders/dev-seed", { data: { scenario: "bad" } });
  return res.status() === 400;
}
