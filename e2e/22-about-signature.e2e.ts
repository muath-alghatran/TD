import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * توقيع العلامة في واجهة «عن TD» (docs/brief-v2.1.md §5): الدرع يمين، ثم خط رأسي بارتفاع العمود،
 * ثم عمود من سطرين محاذيين لليمين: كلمة TRUST DRIVE فوق والعنوان «ترست درايف» تحت، والشارة تحت الصف.
 */
const PATH = "/about";

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

/** ينتظر الخطوط ونهاية حركة الدخول، فالقياس على الحالة النهائية */
async function settle(page: Page): Promise<void> {
  await expect(page.locator(".brand-sig")).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    const sig = document.querySelector(".brand-sig");
    await Promise.all((sig?.getAnimations({ subtree: true }) ?? []).map((a) => a.finished.catch(() => null)));
  });
}

async function boxes(page: Page): Promise<Record<"sig" | "shield" | "rule" | "col" | "word" | "title" | "badge", Box>> {
  return page.evaluate(() => {
    const box = (sel: string) => {
      const r = document.querySelector(sel)!.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    return {
      sig: box(".about-hero .brand-sig"),
      shield: box(".about-hero .brand-sig-shield"),
      rule: box(".about-hero .brand-sig-rule"),
      col: box(".about-hero .brand-sig-col"),
      word: box(".about-hero .brand-sig-word"),
      title: box(".about-hero .brand-sig-title"),
      badge: box(".about-hero .tag"),
    };
  });
}

test("h1 واحد نصه «ترست درايف»، والدرع زخرفي، والكلمة الإنجليزية صورة الشعار", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PATH);
  await settle(page);

  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("ترست درايف");
  await expect(page.locator("main#main")).toHaveCount(1);

  const sig = page.locator(".about-hero .brand-sig");
  await expect(sig.locator("img.brand-sig-shield")).toHaveAttribute("alt", "");
  const word = sig.locator("img.brand-sig-word");
  await expect(word).toHaveAttribute("alt", "Trust Drive");
  expect(await word.evaluate((img: HTMLImageElement) => img.currentSrc)).toContain("td-wordmark-light");
  await expect(sig.locator(".brand-sig-rule")).toHaveAttribute("aria-hidden", "true");

  // ترتيب DOM: الدرع، ثم الخط، ثم الكلمة، ثم العنوان
  const order = await sig.evaluate((el) =>
    [...el.querySelectorAll(".brand-sig-shield, .brand-sig-rule, .brand-sig-word, .brand-sig-title")].map((n) => n.className),
  );
  expect(order).toEqual(["brand-sig-shield", "brand-sig-rule", "brand-sig-word", "brand-sig-title"]);

  // الشارة باقية تحت الصف
  await expect(page.locator(".about-hero .tag")).toHaveText("بإدارة سعودية");
});

test("الترتيب المرئي في RTL والفراغات: الدرع يمين الخط، والكلمة فوق العنوان، والسطران محاذيان لليمين", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PATH);
    await settle(page);
    const b = await boxes(page);

    // الدرع يمين الخط بفراغ 14، والخط يمين العمود بفراغ 14
    expect(b.shield.left - b.rule.right).toBeCloseTo(14, 0);
    expect(b.rule.left - b.col.right).toBeCloseTo(14, 0);
    // الخط 1px بارتفاع العمود
    expect(b.rule.width).toBeCloseTo(1, 1);
    expect(Math.abs(b.rule.height - b.col.height)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(b.rule.top - b.col.top)).toBeLessThanOrEqual(0.5);
    // الكلمة فوق العنوان بفراغ 8، وحافتهما اليمنى واحدة
    expect(b.title.top - b.word.bottom).toBeCloseTo(8, 0);
    expect(Math.abs(b.word.right - b.title.right)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(b.word.right - b.col.right)).toBeLessThanOrEqual(0.5);
    // الشارة تحت الصف بفراغ 14، ومحاذية لليمين مثل الدرع
    expect(b.badge.top - b.sig.bottom).toBeCloseTo(14, 0);
    expect(Math.abs(b.badge.right - b.shield.right)).toBeLessThanOrEqual(0.5);
  }
});

test("المقاسات: 72 و18 ومن 36 إلى 44 على الجوال، و96 و24 و56 من 1024، بصورة واحدة لكل مقاس", async ({ page }) => {
  const cases = [
    { width: 340, shield: 72, word: 18, title: 36 },
    { width: 390, shield: 72, word: 18, title: 39 },
    { width: 820, shield: 72, word: 18, title: 44 },
    { width: 1023, shield: 72, word: 18, title: 44 },
    { width: 1024, shield: 96, word: 24, title: 56 },
    { width: 1440, shield: 96, word: 24, title: 56 },
  ];
  for (const c of cases) {
    await page.setViewportSize({ width: c.width, height: 900 });
    await page.goto(PATH);
    await settle(page);
    const b = await boxes(page);
    expect(b.shield.width, `عرض الدرع عند ${c.width}`).toBeCloseTo(c.shield, 1);
    expect(b.word.height, `ارتفاع الكلمة عند ${c.width}`).toBeCloseTo(c.word, 1);
    // النسبة الأصلية محفوظة: الدرع 257×288 والكلمة 502×76
    expect(b.shield.height / b.shield.width).toBeCloseTo(288 / 257, 1);
    expect(b.word.width / b.word.height).toBeCloseTo(502 / 76, 1);

    const title = page.locator(".about-hero .brand-sig-title");
    const css = await title.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { size: parseFloat(cs.fontSize), weight: cs.fontWeight, lh: parseFloat(cs.lineHeight) };
    });
    expect(css.size, `حجم العنوان عند ${c.width}`).toBeCloseTo(c.title, 1);
    expect(css.weight).toBe("700");
    expect(css.lh / css.size).toBeCloseTo(1.1, 2);
    // العنوان في سطر واحد
    expect(b.title.height).toBeLessThanOrEqual(css.lh + 1);
  }

  // سمات المقاس الأصلية على الصورتين تحجز مكانهما قبل التحميل
  const attrs = await page.evaluate(() =>
    [".about-hero .brand-sig-shield", ".about-hero .brand-sig-word"].map((sel) => {
      const img = document.querySelector<HTMLImageElement>(sel)!;
      return [img.getAttribute("width"), img.getAttribute("height")];
    }),
  );
  expect(attrs).toEqual([
    ["96", "108"],
    ["159", "24"],
  ]);
});

test("تحت 340 ينزل العمود تحت الدرع، وعند 340 يبقى صفاً، ولا تمرير أفقي عند 320", async ({ page }) => {
  for (const width of [320, 339]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(PATH);
    await settle(page);
    const b = await boxes(page);
    expect(b.col.top, `العمود تحت الدرع عند ${width}`).toBeGreaterThanOrEqual(b.shield.bottom);
    expect(Math.abs(b.col.right - b.shield.right)).toBeLessThanOrEqual(0.5);
    await expect(page.locator(".about-hero .brand-sig-rule")).toBeHidden();
    expect(b.title.left).toBeGreaterThanOrEqual(0);
    const scroll = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(scroll.sw, `لا تمرير أفقي عند ${width}`).toBeLessThanOrEqual(scroll.cw);
  }

  await page.setViewportSize({ width: 340, height: 700 });
  await page.goto(PATH);
  await settle(page);
  const row = await boxes(page);
  expect(row.col.right).toBeLessThan(row.shield.left);
  expect(row.title.left).toBeGreaterThanOrEqual(0);
  await expect(page.locator(".about-hero .brand-sig-rule")).toBeVisible();
});

test("الحركة مرة واحدة عند الفتح: الدرع 240ms من 0.96، ثم السطران بصعود 8px بفارق 60ms، بلا إزاحة للتخطيط", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  // إزاحات التخطيط داخل الواجهة تُسجَّل من أول رسم
  await page.addInitScript(() => {
    const w = window as unknown as { __shifts: number };
    w.__shifts = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as { hadRecentInput: boolean; value: number; sources?: { node?: Node | null }[] }[]) {
        if (entry.hadRecentInput) continue;
        const inHero = (entry.sources ?? []).some((s) => s.node instanceof Element && !!s.node.closest(".about-hero"));
        if (inHero) w.__shifts += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(PATH);
  await expect(page.locator("html")).toHaveAttribute("data-motion", "ok");

  const anim = await page.evaluate(() => {
    const read = (sel: string) => {
      const cs = getComputedStyle(document.querySelector(sel)!);
      return [cs.animationName, cs.animationDuration, cs.animationDelay, cs.animationFillMode, cs.animationIterationCount];
    };
    const frames = (name: string) => {
      for (const sheet of document.styleSheets) {
        for (const rule of sheet.cssRules) {
          if (rule instanceof CSSKeyframesRule && rule.name === name) return rule.cssRules[0].cssText.replace(/\s+/g, " ");
        }
      }
      return "";
    };
    return {
      shield: read(".about-hero .brand-sig-shield"),
      word: read(".about-hero .brand-sig-word"),
      title: read(".about-hero .brand-sig-title"),
      shieldFrom: frames("sig-shield"),
      riseFrom: frames("sig-rise"),
    };
  });
  expect(anim.shield).toEqual(["sig-shield", "0.24s", "0s", "backwards", "1"]);
  expect(anim.word).toEqual(["sig-rise", "0.24s", "0.24s", "backwards", "1"]);
  expect(anim.title).toEqual(["sig-rise", "0.24s", "0.3s", "backwards", "1"]);
  expect(anim.shieldFrom).toContain("scale(0.96)");
  expect(anim.shieldFrom).toContain("opacity: 0");
  expect(anim.riseFrom).toContain("translateY(8px)");
  expect(anim.riseFrom).toContain("opacity: 0");

  // بعد الحركة: كل شيء في مكانه وظاهر
  await settle(page);
  for (const sel of [".brand-sig-shield", ".brand-sig-rule", ".brand-sig-word", ".brand-sig-title"]) {
    const el = page.locator(`.about-hero ${sel}`);
    await expect(el).toHaveCSS("opacity", "1");
    await expect(el).toHaveCSS("transform", "none");
  }
  expect(await page.evaluate(() => (window as unknown as { __shifts: number }).__shifts)).toBe(0);
  await context.close();
});

test("مع تقليل الحركة تلاشٍ فقط: لا إزاحة ولا تكبير", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(PATH);
  await expect(page.locator(".brand-sig")).toBeVisible();

  const parts = await page.evaluate(() => {
    // إطارات الحركة المسماة كما في ورقة الأنماط
    const frames = (name: string) => {
      for (const sheet of document.styleSheets) {
        for (const rule of sheet.cssRules) {
          if (rule instanceof CSSKeyframesRule && rule.name === name) return rule.cssText.replace(/\s+/g, " ");
        }
      }
      return "";
    };
    return [".brand-sig-shield", ".brand-sig-rule", ".brand-sig-word", ".brand-sig-title"].map((sel) => {
      const cs = getComputedStyle(document.querySelector(`.about-hero ${sel}`)!);
      return { sel, name: cs.animationName, frames: frames(cs.animationName), transform: cs.transform };
    });
  });
  for (const part of parts) {
    expect(part.name, part.sel).toBe("sig-fade");
    expect(part.frames, part.sel).toContain("opacity: 0");
    expect(part.frames, part.sel).not.toMatch(/transform|translate|scale/);
    expect(part.transform, part.sel).toBe("none");
  }

  await settle(page);
  for (const sel of [".brand-sig-shield", ".brand-sig-word", ".brand-sig-title"]) {
    await expect(page.locator(`.about-hero ${sel}`)).toHaveCSS("opacity", "1");
    await expect(page.locator(`.about-hero ${sel}`)).toHaveCSS("transform", "none");
  }
  await context.close();
});

test("بدون JavaScript كل شيء ظاهر وبلا حركة", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(PATH);
  await expect(page.locator("html")).not.toHaveAttribute("data-motion", "ok");
  await expect(page.locator("h1")).toHaveText("ترست درايف");
  for (const sel of [".brand-sig-shield", ".brand-sig-rule", ".brand-sig-word", ".brand-sig-title"]) {
    const el = page.locator(`.about-hero ${sel}`);
    await expect(el).toBeVisible();
    await expect(el).toHaveCSS("opacity", "1");
    await expect(el).toHaveCSS("animation-name", "none");
  }
  await expect(page.locator(".about-hero .tag")).toBeVisible();
  await context.close();
});

/** نسبة التباين بين لون النص وأفتح بكسل مرسوم خلفه (النص مخفي عند اللقطة) */
async function contrastBehind(context: BrowserContext, page: Page, selector: string): Promise<number> {
  const info = await page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)!;
    const color = getComputedStyle(el).color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    el.style.color = "transparent";
    el.querySelectorAll<SVGElement>("svg").forEach((svg) => (svg.style.visibility = "hidden"));
    const r = el.getBoundingClientRect();
    return { color, clip: { x: r.x, y: r.y, width: r.width, height: r.height } };
  }, selector);
  const shot = await page.screenshot({ clip: info.clip });
  // القراءة في صفحة فارغة: سياسة المحتوى في الموقع لا تعنيها
  const blank = await context.newPage();
  const ratio = await blank.evaluate(
    async ({ b64, color }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const g = canvas.getContext("2d")!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
      const ch = (v: number) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      const lum = (r: number, gr: number, b: number) => 0.2126 * ch(r) + 0.7152 * ch(gr) + 0.0722 * ch(b);
      let lightest = 0;
      for (let i = 0; i < d.length; i += 4) lightest = Math.max(lightest, lum(d[i], d[i + 1], d[i + 2]));
      return (lum(color[0], color[1], color[2]) + 0.05) / (lightest + 0.05);
    },
    { b64: shot.toString("base64"), color: info.color },
  );
  await blank.close();
  return ratio;
}

test("التباين خلف العنوان والشارة لا يقل عن 4.5:1 عند 390 و1440 بالوضعين", async ({ browser }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme });
      const page = await context.newPage();
      await page.goto(PATH);
      await page.waitForLoadState("load");
      await settle(page);
      const title = await contrastBehind(context, page, ".about-hero .brand-sig-title");
      const badge = await contrastBehind(context, page, ".about-hero .tag");
      expect(title, `العنوان ${colorScheme} ${width}`).toBeGreaterThanOrEqual(4.5);
      expect(badge, `الشارة ${colorScheme} ${width}`).toBeGreaterThanOrEqual(4.5);
      await context.close();
    }
  }
});

test("التوقيع موثق في دليل التصميم بمقاسيه على بلوك كحلي", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/styleguide");
  const section = page.locator("section", { has: page.getByRole("heading", { level: 2, name: "توقيع العلامة" }) });
  await expect(section.locator(".steel.block .brand-sig")).toHaveCount(2);
  // في الدليل الاسم فقرة لا عنوان: h1 الصفحة يبقى واحداً
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(section.locator("h1")).toHaveCount(0);

  const sizes = await section.evaluate((el) =>
    [...el.querySelectorAll(".brand-sig")].map((sig) => ({
      shield: sig.querySelector(".brand-sig-shield")!.getBoundingClientRect().width,
      word: sig.querySelector(".brand-sig-word")!.getBoundingClientRect().height,
      title: parseFloat(getComputedStyle(sig.querySelector(".brand-sig-title")!).fontSize),
    })),
  );
  expect(sizes[0].shield).toBeCloseTo(72, 1);
  expect(sizes[0].word).toBeCloseTo(18, 1);
  expect(sizes[1].shield).toBeCloseTo(96, 1);
  expect(sizes[1].word).toBeCloseTo(24, 1);
  expect(sizes[1].title).toBeCloseTo(56, 1);

  const scroll = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(scroll.sw).toBeLessThanOrEqual(scroll.cw);
});
