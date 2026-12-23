import { describe, expect, it } from "vitest";
import { addNoteSchema, parseCustomersQuery, setBlockedSchema } from "./customers";
import { createStaffSchema, parseActivityQuery, savePermissionsSchema } from "./users";

const UUID = "7d5f0c1e-2b44-4c1a-9e3a-0d8f7a2b6c11";

describe("مدخلات العملاء", () => {
  it("الحظر يطلب سبباً وفكّه لا", () => {
    expect(setBlockedSchema.safeParse({ customer_id: UUID, blocked: true, reason: " " }).success).toBe(false);
    expect(setBlockedSchema.safeParse({ customer_id: UUID, blocked: true, reason: "طلبات وهمية" }).success).toBe(true);
    expect(setBlockedSchema.safeParse({ customer_id: UUID, blocked: false }).success).toBe(true);
  });
  it("الملاحظة تُقص وتُرفض إن قصرت", () => {
    expect(addNoteSchema.parse({ customer_id: UUID, body: "  يفضّل المساء  " }).body).toBe("يفضّل المساء");
    expect(addNoteSchema.safeParse({ customer_id: UUID, body: " ا " }).success).toBe(false);
  });
  it("معاملات الرابط الخاطئة تُهمل", () => {
    expect(parseCustomersQuery({ q: " 0500 ", f: "x", page: "-3" })).toEqual({ q: "0500", filter: "all", page: 1 });
    expect(parseCustomersQuery({ f: "blocked", page: "4" })).toEqual({ q: "", filter: "blocked", page: 4 });
  });
});

describe("مدخلات المستخدمين", () => {
  it("الاسم يُصغَّر والصلاحيات القابلة للمنح فقط وبترتيبها", () => {
    const ok = createStaffSchema.parse({ username: " Ahmad.S ", display_name: " أحمد ", role: "supervisor", permissions: ["reports", "approve"] });
    expect(ok).toMatchObject({ username: "ahmad.s", display_name: "أحمد", mfa_required: false, permissions: ["approve", "reports"] });
    expect(createStaffSchema.safeParse({ username: "ab", display_name: "x", role: "supervisor" }).success).toBe(false);
    expect(createStaffSchema.safeParse({ username: "okname", display_name: "x", role: "leader" }).success).toBe(false);
    expect(createStaffSchema.safeParse({ username: "okname", display_name: "x", role: "supervisor", permissions: ["prices"] }).success).toBe(false);
    expect(savePermissionsSchema.safeParse({ staff_id: UUID, permissions: ["users"] }).success).toBe(false);
  });
  it("فلاتر السجل", () => {
    expect(parseActivityQuery({ actor: UUID, entity: "prices", from: "2026-12-01", to: "bad", page: "2" })).toEqual({
      actor: UUID, entity: "prices", action: null, from: "2026-12-01", to: null, page: 2,
    });
    expect(parseActivityQuery({ entity: "DROP TABLE" }).entity).toBeNull();
  });
});
