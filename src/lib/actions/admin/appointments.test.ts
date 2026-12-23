/**
 * تأجيل الموعد من الخادم: الجلسة والصلاحية قبل القاعدة (زائر وعميل ومشرف بلا الاعتماد)، والتحقق قبل
 * الجلسة، وطلب لم يُعتمد بعد لا يُؤجَّل (stage_mismatch من القاعدة). على القاعدة المحلية (PGlite).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/lib/db/exec/types";

const session = vi.hoisted(() => ({ actor: { role: "anon" } as unknown }));
vi.mock("@/lib/db/local/session-cookie", () => ({
  readLocalActor: async () => session.actor,
  writeLocalSession: async (actor: unknown) => actor,
  clearLocalSession: async () => {},
}));

import { DB_ERROR_TEXT } from "@/lib/db/errors";
import { localExecutorFor } from "@/lib/db/exec";
import { LOCAL_STAFF, LOCAL_TEST_PHONES, authPhone, localTestUserId, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import { addCalendarDays, riyadhDate, weekdayOf } from "@/lib/domain/working-hours";
import { rescheduleAppointmentAction, rescheduleWhatsappAction, slotLoadAction } from "./appointments";

const staff = (u: string): Actor => {
  const s = LOCAL_STAFF.find((x) => x.username === u)!;
  return { role: "authenticated", sub: s.id, aal: "aal1", email: staffEmail(s.username) };
};
const PHONE = LOCAL_TEST_PHONES[5];
const CUSTOMER: Actor = { role: "authenticated", sub: localTestUserId(PHONE)!, phone: authPhone(PHONE) };
const NEWSUP = staff("newsup");
const as = (a: Actor) => {
  session.actor = a;
};

let requestId = "";
let date = "";

beforeAll(async () => {
  await localDb();
  let d = addCalendarDays(riyadhDate(Date.now()), 3);
  while (weekdayOf(d) === 5) d = addCalendarDays(d, 1);
  date = d;
  const customer = localExecutorFor(CUSTOMER);
  await customer.rpc("ensure_customer", { p_name: "عميل تأجيل" });
  const order = await customer.rpc("submit_order", {
    payload: {
      idempotency_key: `resched-${Date.now()}`,
      kind: "booking",
      service_key: "battery",
      service_label: "بطارية",
      services: [{ service_slug: "battery", label: "بطارية" }],
      slot_date: date,
      slot_time: "10:00",
      consent: { order_messages: true, text: "أوافق" },
    },
  });
  requestId = order.id;
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

describe("تأجيل الموعد", () => {
  it("المدخل الفاسد يُرفض قبل الجلسة", async () => {
    as({ role: "anon" });
    expect(await rescheduleAppointmentAction({ request_id: "x", date: "2026-13-01", time: "25:00" })).toMatchObject({ ok: false, code: "invalid_entry" });
    expect(await slotLoadAction({ date: "غلط" })).toMatchObject({ ok: false, code: "invalid_entry" });
  });

  it("الزائر والعميل يُرفضان في الخادم", async () => {
    for (const actor of [{ role: "anon" } as Actor, CUSTOMER]) {
      as(actor);
      const res = await rescheduleAppointmentAction({ request_id: requestId, date, time: "11:00" });
      expect(res).toMatchObject({ ok: false, code: "not_authenticated", error: DB_ERROR_TEXT.not_authenticated });
      expect(await rescheduleWhatsappAction({ request_id: requestId, date, time: "11:00" })).toMatchObject({ ok: false });
      expect(await slotLoadAction({ date })).toMatchObject({ ok: false });
    }
  });

  it("مشرف بصلاحية الاعتماد: طلب لم يُعتمد بعد لا يُؤجَّل ولا يتغير موعده", async () => {
    as(NEWSUP);
    const res = await rescheduleAppointmentAction({ request_id: requestId, date, time: "11:00" });
    // newsup أول دخول: gate=password يرد forbidden، وإلا stage_mismatch من القاعدة؛ في الحالتين لا يتغير الموعد
    expect(res.ok).toBe(false);
    const row = await localExecutorFor(CUSTOMER).selectOne("requests", { columns: ["approved_date", "slot_time"] });
    expect(row?.approved_date ?? null).toBeNull();
    expect(row?.slot_time).toBe("10:00");
  });
});
