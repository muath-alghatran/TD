import { describe, expect, it } from "vitest";
import { arrivalCheckSchema, cancelOrderSchema, resumeOrderSchema, returnSchema, reviewSchema } from "./after";

const ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

describe("مخططات ما بعد الطلب", () => {
  it("إكمال البيانات يطلب رقم هيكل صحيحاً أو صورة أو عنواناً", () => {
    expect(resumeOrderSchema.safeParse({ request: ID }).success).toBe(false);
    expect(resumeOrderSchema.safeParse({ request: ID, vin: "JTMHV05J6041234" }).success).toBe(false);
    expect(resumeOrderSchema.safeParse({ request: ID, vin: "JTMHV05J604OOO456" }).success).toBe(false);
    const ok = resumeOrderSchema.safeParse({ request: ID, vin: " jtmhv05j604123456 " });
    expect(ok.success && ok.data.vin).toBe("JTMHV05J604123456");
    expect(resumeOrderSchema.safeParse({ request: ID, istimara_media_id: ID }).success).toBe(true);
  });

  it("وصول الكراتين رقم من 0 إلى 100", () => {
    expect(arrivalCheckSchema.safeParse({ request: ID, cartons_received: 1, ok: true }).success).toBe(true);
    expect(arrivalCheckSchema.safeParse({ request: ID, cartons_received: -1, ok: true }).success).toBe(false);
    expect(arrivalCheckSchema.safeParse({ request: ID, cartons_received: 101, ok: true }).success).toBe(false);
    expect(arrivalCheckSchema.safeParse({ request: ID, cartons_received: Number.NaN, ok: true }).success).toBe(false);
  });

  it("التقييم: القطعة إلزامية من 1 إلى 5", () => {
    const token = "a".repeat(32);
    expect(reviewSchema.safeParse({ token, part_rating: 5, packing_rating: null, matched: true, comment: "ممتاز" }).success).toBe(true);
    expect(reviewSchema.safeParse({ token, part_rating: 6 }).success).toBe(false);
    expect(reviewSchema.safeParse({ token, part_rating: 0 }).success).toBe(false);
    expect(reviewSchema.safeParse({ token: "x", part_rating: 5 }).success).toBe(false);
  });

  it("الإرجاع: بند واحد على الأقل، وبلاغ التلف يشترط صورة، والسبب اختياري في العدول", () => {
    const items = [{ request_item_id: ID, quantity: 1 }];
    expect(returnSchema.safeParse({ request: ID, type: "withdrawal", items }).success).toBe(true);
    expect(returnSchema.safeParse({ request: ID, type: "withdrawal", items: [] }).success).toBe(false);
    expect(returnSchema.safeParse({ request: ID, type: "transit_damage", items }).success).toBe(false);
    expect(returnSchema.safeParse({ request: ID, type: "transit_damage", items, photos: [ID] }).success).toBe(true);
    expect(returnSchema.safeParse({ request: ID, type: "other", items }).success).toBe(false);
  });

  it("الإلغاء بسبب اختياري", () => {
    expect(cancelOrderSchema.safeParse({ request: ID }).success).toBe(true);
    expect(cancelOrderSchema.safeParse({ request: "x" }).success).toBe(false);
  });
});
