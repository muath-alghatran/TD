import { describe, expect, it, vi } from "vitest";
import type { TokenDocumentPhoto } from "@/lib/db/types";

vi.mock("server-only", () => ({}));

const { documentPhotoPath, isDocumentPhotoKey, resolveDocumentPhoto } = await import("./document-photos");

const ID = "0b8f1f3e-5a52-4c1e-9d3a-2f6a7c9e1b10";
const BEFORE: TokenDocumentPhoto = { key: "before", id: ID, bucket: "catalog", path: "u/document_photo/a.webp" };

function deps(photos: TokenDocumentPhoto[], driver: "supabase" | "local" = "supabase") {
  const sign = vi.fn(async (bucket: string, path: string) => `https://storage.example/${bucket}/${path}?token=x`);
  const localBlob = vi.fn(() => ({ bytes: new Uint8Array([1, 2]), type: "image/webp" }));
  const list = vi.fn(async () => photos);
  return { value: { photos: list, driver, sign, localBlob }, sign, localBlob, list };
}

describe("صور وثيقة الصيانة العامة", () => {
  it("Supabase: رابط موقّع لمسار صورة الوثيقة", async () => {
    const d = deps([BEFORE]);
    expect(await resolveDocumentPhoto("tok", "before", d.value)).toEqual({ kind: "redirect", url: `https://storage.example/catalog/${BEFORE.path}?token=x` });
    expect(d.list).toHaveBeenCalledWith("tok");
  });

  it("محلياً: بايتات الصورة من ذاكرة القاعدة", async () => {
    const d = deps([BEFORE], "local");
    expect(await resolveDocumentPhoto("tok", "before", d.value)).toEqual({ kind: "bytes", bytes: new Uint8Array([1, 2]), type: "image/webp" });
    expect(d.localBlob).toHaveBeenCalledWith(ID);
    expect(d.sign).not.toHaveBeenCalled();
  });

  it("مفتاح غير قبل/بعد لا يسأل القاعدة أصلاً، وصورة غير موجودة null", async () => {
    const d = deps([BEFORE]);
    expect(await resolveDocumentPhoto("tok", ID, d.value)).toBeNull();
    expect(await resolveDocumentPhoto("tok", "../x", d.value)).toBeNull();
    expect(d.list).not.toHaveBeenCalled();
    expect(await resolveDocumentPhoto("tok", "after", d.value)).toBeNull();
    expect(isDocumentPhotoKey("after")).toBe(true);
    expect(documentPhotoPath("a b", "after")).toBe("/verify/a%20b/photo/after");
  });

  it("رابط التوقيع الفاشل أو الملف المفقود محلياً null", async () => {
    const d = deps([BEFORE]);
    d.sign.mockResolvedValueOnce(null as unknown as string);
    expect(await resolveDocumentPhoto("tok", "before", d.value)).toBeNull();
    const l = deps([BEFORE], "local");
    l.localBlob.mockReturnValueOnce(undefined as never);
    expect(await resolveDocumentPhoto("tok", "before", l.value)).toBeNull();
  });
});
