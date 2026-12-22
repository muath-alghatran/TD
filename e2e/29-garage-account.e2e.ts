import { expect, test } from "@playwright/test";
import { GARAGE_STORAGE_KEY } from "../src/lib/garage";
import { loginLocal } from "./flows-helpers";

/**
 * «كراجي» الداخل (برومت v3.0 §4.1): كراجي الضيف ينضم لحسابه عند الدخول، فسيارة محفوظة من جهاز آخر تظهر
 * في كراجي بعد الدخول بيانات عرضها من كتالوج السيارات (vehicle_slug وgeneration_id) لا مما على الجهاز.
 * رقم الاختبار 0500000007.
 */
const PHONE = "0500000007";
const CAR_ID = "4f1b6b0a-7d0e-4d8e-9c55-6a3f2f6c9b11";

const CAMRY = {
  id: CAR_ID,
  make: "تويوتا",
  model: "كامري",
  year: 0,
  trim: "",
  vin: "",
  plate: "ر ن ح 4729",
  slug: "toyota-camry",
  generationId: "toyota-camry-xv70",
  generationLabel: "2017-2024",
  generationCode: "XV70",
  savedAt: "2026-12-01T09:00:00.000Z",
};

test("سيارة محفوظة من جهاز أول تظهر في كراجي على جهاز ثانٍ بعد الدخول، بلا قفزة وبلا تكرار", async ({ browser }) => {
  // الجهاز الأول: سيارة في كراجي الضيف ثم الدخول (تُرفع لحسابه)
  const first = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await first.addInitScript(
    ({ key, garage }) => {
      if (window.location.protocol !== "about:" && !window.localStorage.getItem(key)) window.localStorage.setItem(key, garage);
    },
    { key: GARAGE_STORAGE_KEY, garage: JSON.stringify([CAMRY]) },
  );
  const phone1 = await first.newPage();
  await loginLocal(phone1, PHONE);
  await first.close();

  // الجهاز الثاني: بلا شيء محلياً. السيارة تصل مع الصفحة من الخادم (حسابه) بهيكلها وجيلها ولوحتها
  const second = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await second.newPage();
  await loginLocal(page, PHONE);
  expect(await page.evaluate((key) => window.localStorage.getItem(key), GARAGE_STORAGE_KEY)).toBeNull();
  const html = await (await second.request.get("/garage")).text();
  expect(html, "السيارة تُرسم من الخادم لا بعد الترطيب").toContain("تويوتا كامري 2017-2024");

  await page.goto("/garage");
  // حساب الاختبار قد يحمل سيارات رفعتها اختبارات أخرى برقمه، فالمقاس سيارتنا وحدها بمعرّفها
  const cars = page.locator(".garage-item").filter({ has: page.locator(`a[href="/parts?vehicle=${CAR_ID}"]`) });
  await expect(cars).toHaveCount(1);
  await expect(cars.first().locator(".car-name")).toHaveText("تويوتا كامري 2017-2024");
  await expect(cars.first().locator(".garage-art")).toBeVisible();
  await expect(cars.first().getByText("بلا رقم هيكل")).toBeVisible();
  await expect(page.getByText("ما أضفت سيارة بعد")).toHaveCount(0);
  await expect(cars.first().getByRole("link", { name: "اطلب قطعة لها" })).toHaveAttribute("href", `/parts?vehicle=${CAR_ID}`);

  // الجهاز نفسه فيه السيارة محلياً أيضاً: تظهر مرة واحدة
  await page.evaluate(([key, garage]) => window.localStorage.setItem(key, garage), [GARAGE_STORAGE_KEY, JSON.stringify([CAMRY])] as const);
  await page.reload();
  await expect(cars).toHaveCount(1);
  await expect(cars.first().locator(".car-name")).toHaveText("تويوتا كامري 2017-2024");
  await second.close();
});

test("الزائر: كراجي سيارات جهازه فقط، وبلا حساب لا تظهر سيارات غيره", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/garage");
  await expect(page.getByText("ما أضفت سيارة بعد")).toBeVisible();
  await expect(page.locator(".garage-item")).toHaveCount(0);
  await context.close();
});
