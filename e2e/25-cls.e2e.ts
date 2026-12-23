import { expect, test, type Browser, type Page } from "@playwright/test";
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
/**
 * أكثر ما يُخنق معاً من الصفحات. خنق شبكة Chromium (CDP) يعلّق أحياناً كل طلبات صفحة فلا يصلها حدث load،
 * والخادم يجيب عن الملف نفسه مباشرة في ميلي ثوانٍ: مع ثماني صفحات معاً على نواتين علق في 3 من كل 8 جولات،
 * وبدفعات من 4 لم يعلق في 14 جولة (القرار 380).
 */
const MAX_THROTTLED = 4;
/** مهلة حدث load تحت الخنق: الصفحة تكتمل في ثوانٍ، فما زاد تعليق من خنق الشبكة يُعاد قياسه */
const LOAD_TIMEOUT_MS = 20_000;
/**
 * محاولات قياس الحالة الواحدة. يُعاد القياس في حالتين من ازدحام جهاز الاختبار: تحميل علق تحت الخنق، وقفزة فوق
 * الحد والرسم الأول سبق اكتمال وصول محتوى الصفحة (رسم صفحة ناقصة يحرسه اختبار المستند المقطوع آخر الملف).
 * القفزة بعد رسم أول مكتمل لا تُعاد: هي ما تحرسه هذه القياسات. وآخر محاولة تُحسب كما هي (القرار 380).
 */
const ATTEMPTS = 3;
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
  /** وقت اكتمال محتوى الصفحة في المستند (نهاية الفوتر)، وهل سبقه الرسم الأول */
  contentAt: number;
  partial: boolean;
}

/** قياس واحد. null = التحميل علق تحت خنق الشبكة فلم يصل حدث load */
async function measureOnce(browser: Browser, path: string, seed: Seed, shape: "chip" | "open" | "none"): Promise<Measured | null> {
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
        // وقت اكتمال محتوى الصفحة: أول لحظة يصير للفوتر عنصر بعده (أي انتهى وسمه)، وبلا فوتر نهاية تحليل المستند
        const content = { at: -1 };
        (window as unknown as { __content: typeof content }).__content = content;
        const watch = new MutationObserver(() => {
          if (!document.querySelector("footer.site-footer")?.nextSibling) return;
          content.at = performance.now();
          watch.disconnect();
        });
        watch.observe(document, { childList: true, subtree: true });
        document.addEventListener("DOMContentLoaded", () => {
          if (content.at < 0) content.at = performance.now();
          watch.disconnect();
        });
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

    const loaded = await page.goto(path, { waitUntil: "load", timeout: LOAD_TIMEOUT_MS }).then(
      () => true,
      (error: Error) => {
        if (/Timeout \d+ms exceeded/.test(error.message)) return false;
        throw error;
      },
    );
    if (!loaded) return null;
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
      contentAt: Math.round((window as unknown as { __content: { at: number } }).__content.at),
    }));
    return { cls: shifts.reduce((sum, s) => sum + s.value, 0), shifts, issues, ...timing, partial: timing.fcp >= 0 && timing.fcp < timing.contentAt };
  } finally {
    await context.close();
  }
}

/** يقيس الحالة، ويعيد القياس حين يكون السبب ازدحام جهاز الاختبار (شرحه عند ATTEMPTS). آخر محاولة تُحسب كما هي */
async function measure(browser: Browser, path: string, seed: Seed, shape: "chip" | "open" | "none"): Promise<Measured> {
  let last: Measured | null = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    // الطلب المبذور يكفيه بذر واحد: المحاولة التالية تدخل بالحساب نفسه وتجده
    const again: Seed = attempt > 1 && seed.login ? { ...seed, login: { phone: seed.login.phone } } : seed;
    const result = await measureOnce(browser, path, again, shape);
    if (result === null) {
      console.log(`إعادة قياس ${path} (المحاولة ${attempt} من ${ATTEMPTS}): لم يصل حدث load خلال ${LOAD_TIMEOUT_MS / 1000} ثانية تحت خنق الشبكة`);
      continue;
    }
    last = result;
    if (result.cls <= LIMIT || !result.partial) return result;
    console.log(`إعادة قياس ${path} (المحاولة ${attempt} من ${ATTEMPTS}): الرسم الأول سبق اكتمال محتوى الصفحة — ${detail(result)}`);
  }
  if (!last) throw new Error(`لم يكتمل تحميل ${path} تحت الخنق في ${ATTEMPTS} محاولات`);
  return last;
}

/** يقيس الحالات على دفعات من MAX_THROTTLED، بترتيبها */
async function measureAll<T>(cases: readonly T[], run: (item: T) => Promise<Measured>): Promise<Measured[]> {
  const results: Measured[] = [];
  for (let i = 0; i < cases.length; i += MAX_THROTTLED) {
    results.push(...(await Promise.all(cases.slice(i, i + MAX_THROTTLED).map(run))));
  }
  return results;
}

/**
 * كل إدخال بقيمته ووقته والعناصر التي تحركت ومقدار حركتها، ثم وقت أول رسم ووصول الخطوط — يُكتب في رسالة
 * الفشل فيظهر سببه في سجل CI: قفزة وقتها وقت وصول خط بعد أول رسم سببها تبديل الخط لا الترطيب.
 */
function detail(m: Measured): string {
  const shifts = m.shifts.map((s) => `${s.value.toFixed(4)}@${s.at}ms[${s.nodes.join(",")}]`).join(" ");
  return `${shifts} | أول رسم ${m.fcp}ms${m.partial ? ` قبل اكتمال المحتوى (${m.contentAt}ms)` : ""}، والخطوط ${m.fonts.join(",") || "لا شيء"}ms`;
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
  const results = await measureAll(cases, ([, path, seed]) => measure(browser, path, seed, "chip"));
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
  const results = await measureAll(cases, ([, path, seed, shape]) => measure(browser, path, seed, shape));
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
  const results = await measureAll(cases, ([, path, seed]) => measure(browser, path, seed, "none"));
  results.forEach((m, i) => {
    report(cases[i][1], cases[i][0], m);
    expect(m.issues, `لا أخطاء ولا تحذيرات ترطيب (${cases[i][0]})`).toEqual([]);
    expect(m.cls, `CLS: ${cases[i][0]} في ${cases[i][1]}: ${detail(m)}`).toBeLessThanOrEqual(LIMIT);
  });
});

/** نقاط قطع المستند: كل نقطة بداية وسم، وما قبلها هو ما وصل من الصفحة */
const DOCUMENT_CUTS = [
  { name: "المحتوى بلا فوتر", before: '<footer class="site-footer"' },
  // أقصر فوتر ناقص: معه يبقى في الشاشة فراغ، وهو ما كان يمدد المحتوى فينزل الفوتر ثم يرجع
  { name: "الفوتر بعنوان لوحة التعريف وحده", before: '<ul class="id-plate-cells"' },
  { name: "الفوتر بلوحة التعريف وحدها", before: '<div class="foot-grid"' },
  { name: "الفوتر كاملاً قبل فراغ الصفحة", before: '<div class="page-fill"' },
];

/** يعرض المستند المعطى مكان الصفحة، ويرجع موضع كل عنصر من المحتوى والفوتر (بترتيب المستند)، وحشوة body، ونهاية حجز الشريط */
async function documentTops(page: Page, path: string, html: string): Promise<{ tops: string[]; bodyPad: string; spaceEnd: number | null }> {
  await page.route((url) => url.pathname === path, (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }), { times: 1 });
  await page.goto(path, { waitUntil: "load" });
  return page.evaluate(async () => {
    await document.fonts.ready;
    const tops = Array.from(document.querySelectorAll("main, main > *, main h1, footer.site-footer, footer.site-footer > .page > *")).map(
      (el) => `${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").split(" ")[0]} ${Math.round(el.getBoundingClientRect().top + window.scrollY)}`,
    );
    const space = document.querySelector("header.topbar + .topbar-space");
    return { tops, bodyPad: getComputedStyle(document.body).paddingTop, spaceEnd: space ? Math.round(space.getBoundingClientRect().bottom + window.scrollY) : null };
  });
}

test("ما رُسم لا يتحرك حين يصل باقي المستند: المحتوى تحت الشريط والفوتر في مكانه وهو ناقص", async ({ browser }) => {
  // جهاز مزدحم يرسم الصفحة قبل اكتمال تحليل مستندها، فيظهر الفوتر ناقصاً ثم يكتمل (القرار 379). المحاكاة ثابتة:
  // المستند مقطوعاً عند نقاط من الفوتر، بلا JavaScript، ومواضع ما وصل تُقارن بمواضعه في المستند الكامل.
  // «كراجي» أقصر الصفحات ففوترها في أول شاشة (فيها ظهرت القفزة)، والسلة وطلباتي بشريط التجربة فوق المحتوى.
  // على الجوال الصفحة الكاملة أطول من الشاشة، فلا فراغ يتوزع بعد اكتمالها.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ["/garage", "/cart", "/orders"]) {
    const html = await (await context.request.get(path)).text();
    const full = await documentTops(page, path, html);
    expect(full.bodyPad, `${path}: مكان الشريط يحجزه عنصر بعده لا حشوة على body`).toBe("0px");
    expect(full.spaceEnd, `${path}: حجز الشريط 56 بكسل من أعلى الصفحة`).toBe(56);
    expect(Number(full.tops[0].split(" ")[1]), `${path}: المحتوى يبدأ تحت الشريط`).toBeGreaterThanOrEqual(56);
    expect(full.tops.some((row) => row.startsWith("footer.site-footer ")), `${path}: الفوتر في الصفحة`).toBe(true);
    for (const cut of DOCUMENT_CUTS) {
      const at = html.indexOf(cut.before);
      expect(at, `${path}: نقطة القطع «${cut.name}» موجودة في المستند`).toBeGreaterThan(0);
      const part = await documentTops(page, path, html.slice(0, at));
      expect(part.bodyPad, `${path} (${cut.name}): بلا حشوة على body`).toBe("0px");
      expect(part.spaceEnd, `${path} (${cut.name}): حجز الشريط في مكانه`).toBe(56);
      // ما وصل من العناصر بادئة لعناصر المستند الكامل، وبالمواضع نفسها
      expect(part.tops.length, `${path} (${cut.name}): وصل المحتوى`).toBeGreaterThan(1);
      expect(part.tops, `${path} (${cut.name}): مواضع ما وصل كما في الصفحة الكاملة`).toEqual(full.tops.slice(0, part.tops.length));
    }
  }
  await context.close();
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
