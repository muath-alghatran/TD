import { describe, expect, it } from "vitest";
import {
  appSurface,
  dbConfigured,
  dbDriver,
  deploymentEnv,
  isBuildPhase,
  isTrial,
  localDbForbidden,
  localDbUnlinked,
  onVercel,
  supabasePublicEnv,
  trialBanner,
} from "./driver";

const SUPABASE = { NEXT_PUBLIC_SUPABASE_URL: "https://td-test.supabase.co/", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };

describe("المشغّل من متغيرات البيئة", () => {
  it("بلا متغيرات: local، وبمتغيري Supabase العامين: supabase", () => {
    expect(dbDriver({})).toBe("local");
    expect(dbConfigured({})).toBe(false);
    expect(dbDriver(SUPABASE)).toBe("supabase");
    expect(dbConfigured(SUPABASE)).toBe(true);
    // متغير واحد لا يكفي، والفراغ كالغياب
    expect(dbDriver({ NEXT_PUBLIC_SUPABASE_URL: SUPABASE.NEXT_PUBLIC_SUPABASE_URL })).toBe("local");
    expect(dbDriver({ ...SUPABASE, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "  " })).toBe("local");
  });

  it("DB_DRIVER يغلب، وmemory القديمة تعني local، والقيمة المجهولة تُتجاهل", () => {
    expect(dbDriver({ ...SUPABASE, DB_DRIVER: "local" })).toBe("local");
    expect(dbDriver({ DB_DRIVER: "supabase" })).toBe("supabase");
    expect(dbDriver({ ...SUPABASE, DB_DRIVER: "memory" })).toBe("local");
    expect(dbDriver({ ...SUPABASE, DB_DRIVER: "oracle" })).toBe("supabase");
  });

  it("رابط Supabase بلا / في آخره، وnull بلا ربط", () => {
    expect(supabasePublicEnv(SUPABASE)).toEqual({ url: "https://td-test.supabase.co", publishableKey: "sb_publishable_test" });
    expect(supabasePublicEnv({})).toBeNull();
  });
});

describe("السطح والبيئة", () => {
  it("APP_SURFACE يغلب، وبلاه: site على Vercel وboth محلياً", () => {
    expect(appSurface({})).toBe("both");
    expect(appSurface({ VERCEL: "1" })).toBe("site");
    expect(appSurface({ VERCEL: "1", APP_SURFACE: "admin" })).toBe("admin");
    expect(appSurface({ APP_SURFACE: "site" })).toBe("site");
    expect(appSurface({ VERCEL: "1", APP_SURFACE: "nope" })).toBe("site");
  });

  it("التجربة كل ما ليس إنتاج Vercel، والبناء من NEXT_PHASE", () => {
    expect(deploymentEnv({})).toBe("local");
    expect(isTrial({})).toBe(true);
    expect(isTrial({ VERCEL: "1", VERCEL_ENV: "preview" })).toBe(true);
    expect(isTrial({ VERCEL: "1", VERCEL_ENV: "production" })).toBe(false);
    expect(onVercel({ VERCEL_ENV: "preview" })).toBe(true);
    expect(isBuildPhase({ NEXT_PHASE: "phase-production-build" })).toBe(true);
    expect(isBuildPhase({ NEXT_PHASE: "phase-production-server" })).toBe(false);
  });

  it("«القاعدة غير مربوطة»: المحلي على Vercel فقط", () => {
    expect(localDbUnlinked({})).toBe(false);
    expect(localDbUnlinked({ VERCEL: "1" })).toBe(true);
    expect(localDbUnlinked({ VERCEL: "1", ...SUPABASE })).toBe(false);
  });

  it("القاعدة المحلية ممنوعة في إنتاج Vercel وحده", () => {
    expect(localDbForbidden({})).toBe(false);
    expect(localDbForbidden({ VERCEL: "1", VERCEL_ENV: "preview" })).toBe(false);
    expect(localDbForbidden({ VERCEL: "1", VERCEL_ENV: "production" })).toBe(true);
    expect(localDbForbidden({ VERCEL: "1", VERCEL_ENV: "production", DB_DRIVER: "local", ...SUPABASE })).toBe(true);
    expect(localDbForbidden({ VERCEL: "1", VERCEL_ENV: "production", ...SUPABASE })).toBe(false);
  });

  it("الشريط: مخفي في الإنتاج، و«بيئة تجربة» محلياً وفي المعاينة المربوطة، و«غير مربوطة» في المعاينة بلا Supabase", () => {
    const linked = { supabaseUrl: SUPABASE.NEXT_PUBLIC_SUPABASE_URL, supabaseKey: SUPABASE.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
    const unlinked = { supabaseUrl: undefined, supabaseKey: undefined };
    expect(trialBanner({ vercelEnv: "production", ...linked })).toBe("hidden");
    expect(trialBanner({ vercelEnv: "production", ...unlinked })).toBe("hidden");
    expect(trialBanner({ vercelEnv: undefined, ...unlinked })).toBe("trial");
    expect(trialBanner({ vercelEnv: "preview", ...linked })).toBe("trial");
    expect(trialBanner({ vercelEnv: "preview", ...unlinked })).toBe("unlinked");
  });
});
