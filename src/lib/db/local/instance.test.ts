/**
 * القاعدة المحلية وبيانات الاختبار: النسخة المشتركة واحدة، وجدولا الدخول المحليان محجوبان عن الأدوار،
 * والموظفون بكلمات مرورهم وسر القائد، والمدن المفعّلة برسومها (شمعة لجازان)، والبطارية ممنوعة التوصيل.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLocalExecutor } from "../exec/local";
import { LOCAL_ACTIVE_CITIES, LOCAL_LEADER_TOTP_SECRET, LOCAL_STAFF, LOCAL_TEST_CODE, LOCAL_TEST_PHONES, isLocalTestPhone, localStaff, localTestUserId } from "./fixtures";
import { bootLocalDb, localDb, resetLocalDb, type LocalDb } from "./instance";
import { hashLocalPassword, verifyLocalPassword } from "./password";

describe("النسخة المشتركة", () => {
  afterAll(async () => {
    await resetLocalDb();
  });

  it("واحدة على globalThis: النداءان يعطيان النسخة نفسها، وreset يقيم جديدة", async () => {
    const [a, b] = await Promise.all([localDb(), localDb()]);
    expect(a).toBe(b);
    await resetLocalDb();
    const c = await localDb();
    expect(c).not.toBe(a);
  }, 60_000);
});

describe("بيانات الاختبار المحلية", () => {
  let db: LocalDb;
  beforeAll(async () => {
    db = await bootLocalDb();
  }, 120_000);
  afterAll(async () => {
    await db?.close();
  });

  it("أرقام الاختبار التسعة بكود ثابت وحسابات auth بمعرّفات ثابتة", async () => {
    expect(LOCAL_TEST_CODE).toBe("123456");
    expect(LOCAL_TEST_PHONES).toHaveLength(9);
    expect(isLocalTestPhone("0500000009")).toBe(true);
    expect(isLocalTestPhone("0500000010")).toBe(false);
    const users = await db.query<{ id: string; phone: string }>("select id, phone from auth.users where phone like '9665000000%' order by phone");
    expect(users).toEqual(LOCAL_TEST_PHONES.map((p) => ({ id: localTestUserId(p), phone: `966${p.slice(1)}` })));
  });

  it("الموظفون بأدوارهم وصلاحياتهم، وكلمة المرور scrypt تتحقق، وسر القائد مفعّل", async () => {
    const staff = await db.query<{ username: string; role: string; must_change_password: boolean; mfa_required: boolean }>(
      "select username, role, must_change_password, mfa_required from public.staff order by username",
    );
    expect(staff.map((s) => s.username)).toEqual([...LOCAL_STAFF.map((s) => s.username)].sort());
    expect(staff.find((s) => s.username === "newsup")?.must_change_password).toBe(true);
    const perms = await db.query<{ username: string; keys: string[] }>(
      `select s.username, array_agg(p.permission_key order by p.permission_key) as keys
       from public.staff s join public.staff_permissions p on p.staff_id = s.id group by s.username`,
    );
    expect(perms.find((p) => p.username === "supervisor")?.keys).toContain("refund");
    expect(perms.find((p) => p.username === "supervisor2")?.keys).not.toContain("refund");
    const leader = localStaff("leader")!;
    const [hash] = await db.query<{ password_hash: string }>("select password_hash from auth.passwords where user_id = $1", [leader.id]);
    expect(await verifyLocalPassword(leader.password, hash.password_hash)).toBe(true);
    expect(await verifyLocalPassword("wrong", hash.password_hash)).toBe(false);
    const [factor] = await db.query<{ secret: string; status: string }>("select secret, status from auth.mfa_factors where user_id = $1", [leader.id]);
    expect(factor).toEqual({ secret: LOCAL_LEADER_TOTP_SECRET, status: "verified" });
  });

  it("جدولا الدخول المحليان محجوبان عن الزائر والجلسة", async () => {
    const supervisor = localStaff("supervisor")!;
    for (const actor of [{ role: "anon" } as const, { role: "authenticated", sub: supervisor.id } as const]) {
      await expect(db.as(actor, (q) => q("select * from auth.passwords"))).rejects.toThrow(/permission denied/);
      await expect(db.as(actor, (q) => q("select * from auth.mfa_factors"))).rejects.toThrow(/permission denied/);
    }
  });

  it("المدن المفعّلة برسومها: شمعة لجازان من حجم كرتونها (20 كجم)، والبطارية ممنوعة التوصيل", async () => {
    const anon = createLocalExecutor({ role: "anon" }, { db });
    const active = await anon.select("cities", { columns: ["id"], filters: [{ column: "active", op: "eq", value: true }], order: [{ column: "id" }] });
    expect(active.map((c) => c.id)).toEqual([...LOCAL_ACTIVE_CITIES].sort());
    const headlamp = await anon.rpc("quote_shipping", { p_items: [{ item_type: "part", item_ref: "headlamp", quantity: 1 }], p_city_id: "jazan" });
    expect(headlamp.status).toBe("ok");
    expect(headlamp.basis?.chargeable_kg).toBe(20);
    expect(headlamp.fee).toBe(6000);
    const battery = await anon.rpc("quote_shipping", { p_items: [{ item_type: "part", item_ref: "battery", quantity: 1 }], p_city_id: "jazan" });
    expect(battery).toMatchObject({ status: "blocked", reason: "centre_only" });
  });

  it("كلمة المرور: ملح مختلف لكل تشفير، والصيغة الغريبة ترفض", async () => {
    const a = await hashLocalPassword("local-test");
    const b = await hashLocalPassword("local-test");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(await verifyLocalPassword("local-test", b)).toBe(true);
    expect(await verifyLocalPassword("local-test", "bcrypt$x")).toBe(false);
    expect(await verifyLocalPassword("local-test", "scrypt$99999999$8$1$YQ==$YQ==")).toBe(false);
  });
});
