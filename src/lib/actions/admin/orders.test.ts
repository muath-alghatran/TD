/**
 * الصلاحيات من الخادم في قسم الطلبات (برومت v3.0 §5.3 و§8: «زر الاسترداد لا يظهر لمن لا يملكه، والخادم يرفض
 * النداء المباشر»): Server Actions الطلبات على القاعدة المحلية (PGlite) بجلسة مشرف بلا «الاسترداد»
 * (supervisor2)، ومشرف بكل الصلاحيات، وزائر. الرفض قبل القاعدة، وكوكي الجلسة يُستبدل بمنفّذ يختاره الاختبار.
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Actor } from "@/lib/db/exec/types";

const session = vi.hoisted(() => ({ actor: { role: "anon" } as unknown }));

vi.mock("@/lib/db/local/session-cookie", () => ({
  readLocalActor: async () => session.actor,
  writeLocalSession: async (actor: unknown) => actor,
  clearLocalSession: async () => {},
}));
vi.mock("@/lib/db/revalidate", () => ({
  revalidateContent: async (tags: readonly string[]) => ({
    tags: [...tags],
    remote: "skipped",
  }),
}));

import { DB_ERROR_TEXT } from "@/lib/db/errors";
import { LOCAL_STAFF, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { ORDER_MESSAGES } from "@/lib/validation/admin/orders";
import {
  approveOrderAction,
  cancelOrderAction,
  confirmPaymentAction,
  refundOrderAction,
} from "./orders";

const staffActor = (index: number): Actor => ({
  role: "authenticated",
  sub: LOCAL_STAFF[index].id,
  aal: "aal1",
  email: staffEmail(LOCAL_STAFF[index].username),
});
const SUPERVISOR = staffActor(1);
const SUPERVISOR2 = staffActor(2);
const ANON: Actor = { role: "anon" };
const REQUEST = "00000000-0000-4000-8000-000000000001";

function as(actor: Actor): void {
  session.actor = actor;
}

beforeAll(async () => {
  await localDb();
}, 120_000);
afterAll(async () => {
  await resetLocalDb();
});
beforeEach(() => as(ANON));

describe("الاسترداد: بصلاحيته فقط", () => {
  const refund = {
    request_id: REQUEST,
    amount: "10",
    reason: "طلب العميل",
    method: "cash",
  };

  it("مشرف بلا الاسترداد يُرفض من الخادم قبل القاعدة", async () => {
    as(SUPERVISOR2);
    const result = await refundOrderAction(refund);
    expect(result).toEqual({
      ok: false,
      error: DB_ERROR_TEXT.forbidden,
      code: "forbidden",
    });
  });

  it("المشرف بصلاحيته يمر طبقة الخادم ويصل القاعدة (الطلب غير موجود هنا)", async () => {
    as(SUPERVISOR);
    const result = await refundOrderAction(refund);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).not.toBe("forbidden");
  });

  it("الزائر يُرفض بلا جلسة", async () => {
    const result = await refundOrderAction(refund);
    expect(result).toMatchObject({ ok: false, code: "not_authenticated" });
  });

  it("المبلغ والسبب يُتحقق منهما قبل الجلسة", async () => {
    as(SUPERVISOR);
    expect(await refundOrderAction({ ...refund, amount: "abc" })).toMatchObject(
      {
        ok: false,
        code: "invalid_entry",
        error: ORDER_MESSAGES.amount,
        field: "amount",
      },
    );
    expect(await refundOrderAction({ ...refund, reason: "ا" })).toMatchObject({
      ok: false,
      code: "invalid_entry",
      error: ORDER_MESSAGES.reason,
    });
  });
});

describe("الاعتماد والدفع والإلغاء بصلاحياتها", () => {
  it("مشرف بلا الاسترداد ما زال يعتمد ويؤكد الدفع ويلغي (يصل القاعدة)", async () => {
    as(SUPERVISOR2);
    const approve = await approveOrderAction({
      request_id: REQUEST,
      payment_type: "full",
    });
    const pay = await confirmPaymentAction({
      request_id: REQUEST,
      method: "cash",
      amount: "100",
    });
    const cancel = await cancelOrderAction({
      request_id: REQUEST,
      expected: "requested",
      reason: "طلب العميل",
    });
    for (const r of [approve, pay, cancel]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).not.toBe("forbidden");
    }
  });

  it("الرابط اليدوي بلا رقم مرجع مرفوض بسطره", async () => {
    as(SUPERVISOR);
    expect(
      await confirmPaymentAction({
        request_id: REQUEST,
        method: "manual_link",
        amount: "100",
      }),
    ).toMatchObject({
      ok: false,
      code: "invalid_entry",
      field: "reference",
      error: ORDER_MESSAGES.reference_required,
    });
  });

  it("الاعتماد لا يقبل مبلغاً من الواجهة: الحقل يُتجاهل ولا يغيّر شيئاً", async () => {
    as(SUPERVISOR);
    const result = await approveOrderAction({
      request_id: REQUEST,
      payment_type: "full",
      amount: "1",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).not.toBe("invalid_entry");
  });
});
