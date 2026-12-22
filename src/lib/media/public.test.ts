import { describe, expect, it, vi } from "vitest";
import type { Executor } from "@/lib/db/exec";
import { mediaIdOf, mediaPath } from "./public-rule";

vi.mock("server-only", () => ({}));

const { resolvePublicMedia } = await import("./public");

const ID = "0b8f1f3e-5a52-4c1e-9d3a-2f6a7c9e1b10";

function deps(row: { id: string; bucket: string; path: string; kind?: string } | null, driver: "supabase" | "local" = "supabase") {
  const sign = vi.fn(async (bucket: string, path: string) => `https://storage.example/${bucket}/${path}?token=x`);
  const localBlob = vi.fn(() => ({ bytes: new Uint8Array([1, 2, 3]), type: "image/webp" }));
  const db = { selectOne: vi.fn(async () => (row ? { kind: "catalog", ...row } : null)) } as unknown as Executor;
  return { value: { db, driver, sign, localBlob }, sign, localBlob };
}

describe("عرض وسائط الكتالوج للعموم", () => {
  it("حاوية catalog في Supabase: تحويل إلى رابط موقّع", async () => {
    const d = deps({ id: ID, bucket: "catalog", path: "u/catalog/a.webp" });
    expect(await resolvePublicMedia(ID, d.value)).toEqual({ kind: "redirect", url: "https://storage.example/catalog/u/catalog/a.webp?token=x" });
    expect(d.sign).toHaveBeenCalledWith("catalog", "u/catalog/a.webp");
  });

  it("محلياً: البايتات من ذاكرة القاعدة", async () => {
    const d = deps({ id: ID, bucket: "catalog", path: "p" }, "local");
    expect(await resolvePublicMedia(ID, d.value)).toEqual({ kind: "bytes", bytes: new Uint8Array([1, 2, 3]), type: "image/webp" });
    expect(d.sign).not.toHaveBeenCalled();
  });

  it.each(["customer", "shipping", "leader"])("حاوية %s لا تُخدم أبداً ولا يُوقَّع لها رابط", async (bucket) => {
    for (const driver of ["supabase", "local"] as const) {
      const d = deps({ id: ID, bucket, path: "x/y.jpg" }, driver);
      expect(await resolvePublicMedia(ID, d.value), `${bucket}/${driver}`).toBeNull();
      expect(d.sign).not.toHaveBeenCalled();
      expect(d.localBlob).not.toHaveBeenCalled();
    }
  });

  // صور الوثائق في الحاوية نفسها (catalog) لكنها خاصة بطلب عميل: تُخدم من مسار التحقق بعد فحص الرمز، لا من /media
  it.each(["document_photo", "istimara", "package", "supplier_invoice", "review"])("صف نوعه %s في حاوية catalog لا يُخدم للعموم", async (kind) => {
    for (const driver of ["supabase", "local"] as const) {
      const d = deps({ id: ID, bucket: "catalog", path: "u/catalog/a.webp", kind }, driver);
      expect(await resolvePublicMedia(ID, d.value), `${kind}/${driver}`).toBeNull();
      expect(d.sign).not.toHaveBeenCalled();
      expect(d.localBlob).not.toHaveBeenCalled();
    }
  });

  it.each(["u/document_photo/a.webp", "u/catalog/../document_photo/a.webp", "u//a.webp", "./a.webp"])("مسار %s لا يُخدم ولو كان نوع الصف عاماً", async (path) => {
    const d = deps({ id: ID, bucket: "catalog", path, kind: "catalog" });
    expect(await resolvePublicMedia(ID, d.value)).toBeNull();
    expect(d.sign).not.toHaveBeenCalled();
  });

  it("معرّف غير صالح أو صف غير موجود: لا شيء، وغير الصالح لا يصل القاعدة", async () => {
    const d = deps({ id: ID, bucket: "catalog", path: "p" });
    expect(await resolvePublicMedia("../etc/passwd", d.value)).toBeNull();
    expect(d.value.db.selectOne).not.toHaveBeenCalled();
    expect(await resolvePublicMedia(ID, deps(null).value)).toBeNull();
  });
});

describe("قيمة حقل الصورة في الكتالوج", () => {
  it("المسار والمعرّف يتقابلان، وغيرهما لا يُقرأ معرّفاً", () => {
    expect(mediaPath(ID)).toBe(`/media/${ID}`);
    expect(mediaIdOf(`/media/${ID}`)).toBe(ID);
    expect(mediaIdOf("/images/a.webp")).toBeNull();
    expect(mediaIdOf("/media/not-a-uuid")).toBeNull();
    expect(mediaIdOf(`https://x.test/media/${ID}`)).toBeNull();
  });
});
