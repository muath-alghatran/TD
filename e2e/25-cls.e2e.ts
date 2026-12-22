import { expect, test, type Browser } from "@playwright/test";
import { CURRENT_VEHICLE_KEY } from "../src/lib/current-vehicle";
import { GARAGE_STORAGE_KEY } from "../src/lib/garage";
import { VEHICLE_SHAPE_ATTR, VEHICLE_SHAPE_KEY } from "../src/lib/vehicle-shape";
import { loginLocal } from "./flows-helpers";
import { seedOrder } from "./orders-helpers";

/**
 * قفزة التخطيط (برومت v2.1، القسم 7): منتقي السيارة كان يُركَّب بعد الترطيب فيدفع باقي النموذج
 * تحته. الآن يصل من الخادم بشكله، والزائر العائد يرى هيكل الشريحة قبل أول رسم
 * (src/lib/vehicle-shape.ts)، فلا يتحرك شيء حين يكتمل الترطيب.
 *
 * لماذا الخنق: على جهاز سريع يكتمل الترطيب قبل أول رسم فلا تُسجَّل القفزة أصلاً. مع CPU ×4 وشبكة
 * 4G بطيئة (تأخير 150ms، تنزيل 1.6Mbps، رفع 750kbps) يُرسم ما وصل من الخادم أولاً ثم يأتي
 * الترطيب بعده بوضوح، وهذا ما يراه جوال متوسط. القياس: مجموع كل إدخالات layout-shift (عدا ما
 * يتبع ضغطة) من بداية التحميل حتى تهدأ الصفحة ثانيتين بعد الترطيب. المجموع حد أعلى لـCLS
 * (الذي يأخذ أسوأ نافذة فقط)، فما ينجح هنا ينجح هناك.
 */

const LIMIT = 0.05;
const QUIET_MS = 2000;
const PAGES = ["/keys", "/parts/alternator", "/booking", "/tow", "/parts"];

/** ما في المتصفح قبل التحميل: كراجي، ومسودة الجلسة وعلامة شكلها كما يكتبهما التطبيق */
interface Seed {
  garage?: unknown[];
  draft?: unknown;
  flag?: "chip" | "open";
  /** سلة ضيف مزروعة على الجهاز (td-cart) */
  cart?: unknown;
  /** عميل داخل برقم اختبار قبل القياس (بلا خنق)، ومعه طلب «تحت المراجعة» مبذور إن طُلب */
  login?: { phone: string; order?: boolean };
}

/** سيارة في كراجي بجيل معروف: الزائر العائد يبدأ بشريحة سيارته في كل نموذج */
const CAMRY = {
  id: "g-cls",
  make: "تويوتا",
  model: "كامري",
  year: 0,
  trim: "",
  vin: "",
  plate: "—",
  slug: "toyota-camry",
  generationId: "toyota-camry-xv70",
  generationLabel: "2017-2024",
  generationCode: "XV70",
  savedAt: "2026-12-01T09:00:00.000Z",
};
const CAMRY_LABEL = "تويوتا كامري 2017-2024";
/** هيكل غير الافتراضي: رسم «مكانها في السيارة» في صفحة القطعة يتبدل لهيكل سيارة العميل */
const HILUX = { ...CAMRY, id: "g-hilux", model: "هايلكس", slug: "toyota-hilux", generationId: "toyota-hilux-an110", generationLabel: "2015-2025", generationCode: "AN110", body: "pickup" };
/** مسودة منتقي السيارة كما يحفظها src/lib/current-vehicle.ts: سيارة من القائمة بجيلها */
const LIST_DRAFT = { mode: { kind: "list" }, brand: "تويوتا", slug: "toyota-camry", generationId: "toyota-camry-xv70", year: "", otherText: "" };

const FIRST: Seed = {};
const RETURNING: Seed = { garage: [CAMRY] };

interface Shift {
  value: number;
  at: number;
  nodes: string[];
}

interface Measured {
  cls: number;
  shifts: Shift[];
  issues: string[];
  /** وقت أول رسم للمحتوى، ووقت وصول كل ملف خط (بالمللي ثانية من بداية التحميل) */
  fcp: number;
  fonts: number[];
}

async function measure(browser: Browser, path: string, seed: Seed, shape: "chip" | "open" | "none"): Promise<Measured> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  try {
    if (seed.login) {
      // الدخول وبذر الطلب قبل القياس وبلا خنق: المقاس حالة الصفحة بعد أن صار العميل داخلاً
      const setup = await context.newPage();
      await loginLocal(setup, seed.login.phone);
      if (seed.login.order) await seedOrder(setup, "requested_pickup");
      await setup.close();
    }
    await context.addInitScript(
      ({ local, session }) => {
        if (window.location.protocol === "about:") return;
        try {
          for (const [key, value] of local) window.localStorage.setItem(key, value);
          for (const [key, value] of session) if (!window.sessionStorage.getItem(key)) window.sessionStorage.setItem(key, value);
        } catch {
          // التخزين غير متاح
        }
        const shifts: { value: number; at: number; nodes: string[] }[] = [];
        (window as unknown as { __shifts: typeof shifts }).__shifts = shifts;
        const name = (node: Node | null): string => {
          if (!(node instanceof Element)) return node ? node.nodeName : "؟";
          const cls = typeof node.className === "string" && node.className ? "." + node.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
          return node.tagName.toLowerCase() + (node.id ? "#" + node.id : "") + cls;
        };
        type Source = { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly };
        // العنصر ومقدار حركته: «ol.steps(y 256→278)»، ومعه الارتفاع أو الأفقي إن تغيّرا
        const moved = (s: Source): string => {
          const a = s.previousRect;
          const b = s.currentRect;
          const parts = [`y ${Math.round(a.y)}→${Math.round(b.y)}`];
          if (Math.round(a.x) !== Math.round(b.x)) parts.push(`x ${Math.round(a.x)}→${Math.round(b.x)}`);
          if (Math.round(a.height) !== Math.round(b.height)) parts.push(`h ${Math.round(a.height)}→${Math.round(b.height)}`);
          return `${name(s.node)}(${parts.join(" ")})`;
        };
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const e = entry as PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: Source[] };
            if (e.hadRecentInput) continue;
            shifts.push({ value: e.value, at: Math.round(e.startTime), nodes: (e.sources ?? []).map(moved) });
          }
        }).observe({ type: "layout-shift", buffered: true });
      },
      {
        local: [...(seed.garage ? [[GARAGE_STORAGE_KEY, JSON.stringify(seed.garage)]] : []), ...(seed.cart ? [["td-cart", JSON.stringify(seed.cart)]] : [])],
        session: [...(seed.draft ? [[CURRENT_VEHICLE_KEY, JSON.stringify(seed.draft)]] : []), ...(seed.flag ? [[VEHICLE_SHAPE_KEY, seed.flag]] : [])],
      },
    );

    const page = await context.newPage();
    const issues: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || /hydrat/i.test(msg.text())) issues.push(`${msg.type()}: ${msg.text()}`);
    });
    page.on("pageerror", (error) => issues.push(`pageerror: ${error.message}`));

    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    await page.goto(path, { waitUntil: "load" });
    // بعد الترطيب: حقل السيارة بحالته الحقيقية — الشريحة للعائد والمنتقي المفتوح للجديد
    const field = page.locator(".vehicle-field:not([data-pending])");
    if (shape === "none") await expect(page.locator("main#main")).toBeVisible({ timeout: 30_000 });
    else if (shape === "chip") await expect(field.locator(".vchip .chg")).toBeVisible({ timeout: 30_000 });
    else await expect(field.locator(".vpanel .vbtn").first()).toBeVisible({ timeout: 30_000 });

    // تهدأ الصفحة: لا إدخال جديد لثانيتين
    const read = () => page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts);
    let shifts = await read();
    for (let round = 0; round < 4; round += 1) {
      await page.waitForTimeout(QUIET_MS);
      const next = await read();
      const quiet = next.length === shifts.length;
      shifts = next;
      if (quiet) break;
    }
    const timing = await page.evaluate(() => ({
      fcp: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1),
      fonts: performance
        .getEntriesByType("resource")
        .filter((r) => /\.woff2(\?|$)/.test(r.name))
        .map((r) => Math.round((r as PerformanceResourceTiming).responseEnd)),
    }));
    return { cls: shifts.reduce((sum, s) => sum + s.value, 0), shifts, issues, ...timing };
  } finally {
    await context.close();
  }
}

/**
 * كل إدخال بقيمته ووقته والعناصر التي تحركت ومقدار حركتها، ثم وقت أول رسم ووصول الخطوط — يُكتب في رسالة
 * الفشل فيظهر سببه في سجل CI: قفزة وقتها وقت وصول خط بعد أول رسم سببها تبديل الخط لا الترطيب.
 */
function detail(m: Measured): string {
  const shifts = m.shifts.map((s) => `${s.value.toFixed(4)}@${s.at}ms[${s.nodes.join(",")}]`).join(" ");
  return `${shifts} | أول رسم ${m.fcp}ms، والخطوط ${m.fonts.join(",") || "لا شيء"}ms`;
}

function report(path: string, visitor: string, m: Measured): void {
  if (!process.env.CLS_REPORT) return;
  console.log(`CLS ${path} ${visitor}: ${m.cls.toFixed(4)} ${detail(m)}`);
}

for (const path of PAGES) {
  test(`بلا قفزة تخطيط في ${path}: الزائر الجديد والعائد، مع CPU ×4 وشبكة بطيئة`, async ({ browser }) => {
    // الزائران معاً: كل واحد في سياقه وخنقه، فيبقى الاختبار قصيراً
    const [first, returning] = await Promise.all([measure(browser, path, FIRST, "open"), measure(browser, path, RETURNING, "chip")]);
    report(path, "first", first);
    report(path, "returning", returning);

    expect(first.issues, "لا أخطاء ولا تحذيرات ترطيب (زائر جديد)").toEqual([]);
    expect(returning.issues, "لا أخطاء ولا تحذيرات ترطيب (زائر عائد)").toEqual([]);
    expect(first.cls, `CLS للزائر الجديد في ${path}: ${detail(first)}`).toBeLessThanOrEqual(LIMIT);
    expect(returning.cls, `CLS للزائر العائد في ${path}: ${detail(returning)}`).toBeLessThanOrEqual(LIMIT);
  });
}

test("بلا قفزة تخطيط مع سيارة الجلسة، وهيكل غير الافتراضي، ورابط ‎?vehicle=‎ من كراجي", async ({ browser }) => {
  const cases: [string, string, Seed][] = [
    // سيارة اختارها في هذه الجلسة ولم تُحفظ في كراجي بعد: الشريحة من علامة الشكل
    ["سيارة الجلسة", "/keys", { draft: LIST_DRAFT, flag: "chip" }],
    ["هايلكس من كراجي", "/parts/alternator", { garage: [HILUX] }],
    // مسودة ناقصة في الجلسة (منتقٍ مفتوح) والرابط يطلب سيارة من كراجي: الشريحة تغلب
    ["رابط كراجي", `/booking?vehicle=${CAMRY.id}`, { garage: [CAMRY], draft: { ...LIST_DRAFT, slug: "", generationId: "" }, flag: "open" }],
  ];
  const results = await Promise.all(cases.map(([, path, seed]) => measure(browser, path, seed, "chip")));
  results.forEach((m, i) => {
    report(cases[i][1], cases[i][0], m);
    expect(m.issues, `لا أخطاء ولا تحذيرات ترطيب (${cases[i][0]})`).toEqual([]);
    expect(m.cls, `CLS: ${cases[i][0]} في ${cases[i][1]}: ${detail(m)}`).toBeLessThanOrEqual(LIMIT);
  });
});

test("بلا قفزة تخطيط في /parts والمخطط أعلاها: هيكل غير الافتراضي، ورابط نقطة، ونظام في الرابط", async ({ browser }) => {
  // المخطط بعد البحث (برومت v2.1، القسم 7): نسخة الخادم تُستبدل بالمخطط التفاعلي في الصندوق نفسه
  const cases: [string, string, Seed, "chip" | "open"][] = [
    // سيارة العميل بيك أب: الرسم يتبدل لهيكلها حين يُحمَّل منطق المخطط، والمخطط في أول شاشة
    ["هايلكس من كراجي", "/parts", { garage: [HILUX] }, "chip"],
    ["رابط نقطة", "/parts#dg-z7", FIRST, "open"],
    ["رابط نقطة لزائر عائد", "/parts#dg-z7", RETURNING, "chip"],
    ["نظام في الرابط", "/parts?system=chassis", FIRST, "open"],
  ];
  const results = await Promise.all(cases.map(([, path, seed, shape]) => measure(browser, path, seed, shape)));
  results.forEach((m, i) => {
    report(cases[i][1], cases[i][0], m);
    expect(m.issues, `لا أخطاء ولا تحذيرات ترطيب (${cases[i][0]})`).toEqual([]);
    expect(m.cls, `CLS: ${cases[i][0]} في ${cases[i][1]}: ${detail(m)}`).toBeLessThanOrEqual(LIMIT);
  });
});

/** سلة ضيف بقطعتين لجازان: السعر والرسوم يصلان بعد الترطيب بحجز مكانهما */
const J200 = { vehicle_slug: "toyota-land-cruiser", generation_id: "toyota-land-cruiser-j200", label: "تويوتا لاندكروزر 2008-2021" };
const GUEST_CART = {
  owner: null,
  dirty: false,
  items: [
    { item_type: "part", item_ref: "alternator", grade: "agency", quantity: 1, vehicle: J200, name: "دينمو", grade_name: "وكالة" },
    { item_type: "part", item_ref: "headlamp", grade: "agency", quantity: 2, vehicle: J200, name: "شمعة أمامية", grade_name: "وكالة" },
  ],
};

test("بلا قفزة تخطيط في /cart و/checkout و/orders و/garage: سلة ضيف مزروعة، وزائر، وعميل داخل بطلب", async ({ browser }) => {
  // السلة تُقرأ من الجهاز والأسعار من الخادم، وطلباتي وكراجي من الحساب: كلها تحجز مكانها قبل وصول بياناتها
  const cases: [string, string, Seed][] = [
    ["سلة ضيف مزروعة", "/cart", { cart: GUEST_CART }],
    ["زائر بسلة فاضية", "/cart", {}],
    ["إتمام بسلة ضيف", "/checkout", { cart: GUEST_CART }],
    ["إتمام بسلة فاضية", "/checkout", {}],
    ["طلباتي لزائر", "/orders", {}],
    ["طلباتي لعميل بطلب", "/orders", { login: { phone: "0500000004", order: true } }],
    ["كراجي لزائر بسيارة", "/garage", { garage: [CAMRY] }],
    ["كراجي لعميل داخل", "/garage", { login: { phone: "0500000004" } }],
  ];
  const results = await Promise.all(cases.map(([, path, seed]) => measure(browser, path, seed, "none")));
  results.forEach((m, i) => {
    report(cases[i][1], cases[i][0], m);
    expect(m.issues, `لا أخطاء ولا تحذيرات ترطيب (${cases[i][0]})`).toEqual([]);
    expect(m.cls, `CLS: ${cases[i][0]} في ${cases[i][1]}: ${detail(m)}`).toBeLessThanOrEqual(LIMIT);
  });
});

test("قبل الترطيب: الزائر العائد يرى هيكل الشريحة، والجديد يرى المنتقي المفتوح، وبلا JavaScript لا حقل", async ({ browser }) => {
  // ملفات JavaScript محجوبة فلا ترطيب، والسكربتات المضمّنة في <head> تعمل
  const before = async (seed: Seed, javaScriptEnabled = true) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled });
    await context.route(/\/_next\/static\/.*\.js(\?.*)?$/, (route) => route.abort());
    if (seed.garage) {
      await context.addInitScript(
        ({ key, garage }) => {
          if (window.location.protocol !== "about:") window.localStorage.setItem(key, garage);
        },
        { key: GARAGE_STORAGE_KEY, garage: JSON.stringify(seed.garage) },
      );
    }
    const page = await context.newPage();
    await page.goto("/keys", { waitUntil: "domcontentloaded" });
    return { context, page, field: page.locator(".vehicle-field[data-pending]") };
  };

  const returning = await before(RETURNING);
  await expect(returning.page.locator("html")).toHaveAttribute(VEHICLE_SHAPE_ATTR, "chip");
  await expect(returning.field.locator(".vchip-wait")).toBeVisible();
  await expect(returning.field.locator(".vpanel")).toBeHidden();
  const waitBox = await returning.field.locator(".vchip-wait").boundingBox();
  await returning.context.close();

  const first = await before(FIRST);
  await expect(first.page.locator("html")).toHaveAttribute(VEHICLE_SHAPE_ATTR, "open");
  await expect(first.field.locator(".vchip-wait")).toBeHidden();
  await expect(first.field.getByRole("button", { name: "تويوتا", exact: true })).toBeVisible();
  await first.context.close();

  const noScript = await before(RETURNING, false);
  await expect(noScript.page.locator(".vehicle-field")).toBeHidden();
  await expect(noScript.page.getByRole("heading", { name: "أنواع الأطقم" })).toBeVisible();
  await noScript.context.close();

  // بعد الترطيب: الشريحة الحقيقية باسم السيارة وبأبعاد الهيكل نفسها
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(
    ({ key, garage }) => {
      if (window.location.protocol !== "about:") window.localStorage.setItem(key, garage);
    },
    { key: GARAGE_STORAGE_KEY, garage: JSON.stringify([CAMRY]) },
  );
  const page = await context.newPage();
  await page.goto("/keys");
  const chip = page.locator(".vehicle-field:not([data-pending]) .vchip");
  await expect(chip.locator(".vchip-label")).toHaveText(CAMRY_LABEL);
  await expect(page.locator(".vchip-wait")).toHaveCount(0);
  const chipBox = await chip.boundingBox();
  expect(chipBox?.height).toBeCloseTo(waitBox?.height ?? 0, 1);
  expect(chipBox?.width).toBeCloseTo(waitBox?.width ?? 0, 1);
  await context.close();
});
