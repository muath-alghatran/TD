/**
 * كل دالة RPC في src/lib/db/types.ts موجودة في القاعدة بأسماء معاملاتها نفسها، ولها صلاحية التنفيذ
 * المناسبة (لا دالة واجهة بلا منح، ولا منح لدالة غير معلنة في الأنواع).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RPC_ARGS } from "@/lib/db/types";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb({ seed: false });
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe("دوال RPC", () => {
  it("أسماء الدوال ومعاملاتها تطابق الأنواع", async () => {
    const rows = await t.query<{ proname: string; args: string[] | null }>(
      `select p.proname, coalesce(p.proargnames[1:p.pronargs], '{}') as args
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'`,
    );
    const byName = new Map(rows.map((r) => [r.proname, r.args ?? []]));
    for (const [name, args] of Object.entries(RPC_ARGS)) {
      expect(byName.has(name), name).toBe(true);
      expect(byName.get(name), name).toEqual([...args]);
    }
  });

  it("كل دالة يملك authenticated تنفيذها معلنة في الأنواع أو مساعدة سياسات", async () => {
    const rows = await t.query<{ proname: string }>(
      `select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype
         and has_function_privilege('authenticated', p.oid, 'execute')`,
    );
    const helpers = new Set(["owns_request", "jwt_aal", "jwt_issued_at", "is_end_user", "riyadh_date", "mask_phone", "shipment_transition_ok", "_media_row_ok"]);
    const unexpected = rows.map((r) => r.proname).filter((n) => !(n in RPC_ARGS) && !helpers.has(n));
    expect(unexpected).toEqual([]);
  });
});
