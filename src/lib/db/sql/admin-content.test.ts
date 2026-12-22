/**
 * المحتوى ومكتبة الصور في لوحة التحكم (برومت v3.0 §5.6): الكتابة المباشرة بجلسة الموظف تحرسها RLS
 * والمحفّزات، فيثبت هنا ما تعتمد عليه الواجهة: المشرف يعدّل المسودة ولا يعتمد، والقائد يعتمد، وأي تعديل بعد
 * الاعتماد نسخة جديدة مسودة، وكل تعديل في content_versions، ومن بلا edit_content لا يكتب، والنص البديل إلزامي.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStaff, createTestDb, type TestDb } from "./harness";
import { errorOf } from "./fixtures";

let t: TestDb;
let leader: Awaited<ReturnType<typeof createStaff>>;
let editor: Awaited<ReturnType<typeof createStaff>>;
let plain: Awaited<ReturnType<typeof createStaff>>;

beforeAll(async () => {
  t = await createTestDb();
  leader = await createStaff(t, `lead${Date.now()}`, "leader");
  editor = await createStaff(t, `editor${Date.now()}`, "supervisor", ["edit_content"]);
  plain = await createStaff(t, `plain${Date.now()}`, "supervisor", ["approve"]);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

describe("السياسات: مسودة ثم اعتماد القائد", () => {
  it("المشرف يعدّل المسودة ولا يعتمد، والقائد يعتمد، وبعد الاعتماد التعديل نسخة جديدة مسودة", async () => {
    const edit = await t.run<{ version: number; status: string }>(
      editor.actor, "update public.policies set body = $1 where slug = 'shipping' returning version, status", ["نص تجريبي للاختبار"],
    );
    expect(edit[0]).toMatchObject({ version: 2, status: "draft" });

    const denied = await errorOf(t.run(editor.actor, "update public.policies set status = 'approved' where slug = 'shipping'"));
    expect(denied.message).toBe("leader_only");

    const ok = await t.run<{ status: string; approved_by: string; approved_at: string }>(
      leader.actor, "update public.policies set status = 'approved' where slug = 'shipping' returning status, approved_by, approved_at",
    );
    expect(ok[0].status).toBe("approved");
    expect(ok[0].approved_by).toBe(leader.id);
    expect(ok[0].approved_at).toBeTruthy();

    const again = await t.run<{ version: number; status: string; approved_at: string | null }>(
      editor.actor, "update public.policies set body = $1 where slug = 'shipping' returning version, status, approved_at", ["نص تجريبي معدّل"],
    );
    expect(again[0]).toMatchObject({ version: 3, status: "draft", approved_at: null });
  });

  it("من بلا edit_content لا يعدّل، والتعديل يظهر في content_versions بنسخته السابقة", async () => {
    const none = await t.run(plain.actor, "update public.policies set body = 'x' where slug = 'privacy' returning slug");
    expect(none).toHaveLength(0);
    const versions = await t.run<{ before: { body: string | null }; after: { body: string } }>(
      leader.actor, "select before, after from public.content_versions where table_name = 'policies' and row_key = 'shipping' order by id",
    );
    expect(versions.length).toBeGreaterThanOrEqual(3);
    expect(versions[0].before.body).toBeNull();
    expect(versions[0].after.body).toBe("نص تجريبي للاختبار");
  });
});

describe("الأسئلة الشائعة وقوالب الرسائل ونصوص السطحة", () => {
  it("المشرف بصلاحية المحتوى يضيف السؤال ويعدّله ويحذفه، وكلها في النسخ", async () => {
    await t.run(editor.actor, "insert into public.faq (id, scopes, q, a, sort) values ('t-new', '{support}', 'سؤال؟', 'جواب', 99)");
    await t.run(editor.actor, "update public.faq set a = 'جواب معدّل' where id = 't-new'");
    await t.run(editor.actor, "delete from public.faq where id = 't-new'");
    const rows = await t.run<{ before: unknown; after: unknown }>(
      leader.actor, "select before, after from public.content_versions where table_name = 'faq' and row_key = 't-new' order by id",
    );
    expect(rows).toHaveLength(3);
    expect(rows[0].before).toBeNull();
    expect(rows[2].after).toBeNull();
    const denied = await errorOf(t.run(plain.actor, "insert into public.faq (id, scopes, q, a) values ('t-no', '{support}', 'q', 'a')"));
    expect(denied.message).toMatch(/row-level security/);
  });

  it("قوالب الرسائل للموظفين فقط، والسطحة أعمدتها الثلاثة وحدها", async () => {
    const anon = await errorOf(t.run({ role: "anon" }, "select key from public.message_templates"));
    expect(anon.message).toMatch(/permission denied/);
    await t.run(editor.actor, "update public.message_templates set body = body || ' ' where key = 'ready_for_pickup'");
    const tow = await t.run<{ tow_scope: string }>(editor.actor, "update public.site set tow_scope = 'نطاق تجريبي' returning tow_scope");
    expect(tow[0].tow_scope).toBe("نطاق تجريبي");
    const other = await errorOf(t.run(editor.actor, "update public.site set city = 'x'"));
    expect(other.message).toMatch(/permission denied/);
  });
});

describe("مكتبة الصور", () => {
  it("النص البديل إلزامي، والمشرف يستبدل الحجم ولا يحذف، والقائد يحذف", async () => {
    const ins = `insert into public.media (bucket, path, alt, width, height, bytes, kind, uploaded_by) values ('catalog', $1, $2, 10, 10, 100, 'catalog', $3) returning id`;
    // المسار كما يكتبه الرفع: <صاحب الصف>/<النوع>/<معرّف>.<صيغة> (سياسة media_insert)
    const path = () => `${editor.id}/catalog/${randomUUID()}.webp`;
    const empty = await errorOf(t.run(editor.actor, ins, [path(), "   ", editor.id]));
    expect(empty.message).toMatch(/media_alt_check|check constraint/);
    const loose = await errorOf(t.run(editor.actor, ins, [`${editor.id}/b.webp`, "صورة تجريبية", editor.id]));
    expect(loose.message).toMatch(/row-level security/);
    const [row] = await t.run<{ id: string }>(editor.actor, ins, [path(), "صورة تجريبية", editor.id]);
    const up = await t.run<{ bytes: number }>(editor.actor, "update public.media set bytes = 250, width = 20, alt = 'وصف جديد' where id = $1 returning bytes", [row.id]);
    expect(up[0].bytes).toBe(250);
    const gone = await t.run(editor.actor, "delete from public.media where id = $1 returning id", [row.id]);
    expect(gone).toHaveLength(0);
    const del = await t.run(leader.actor, "delete from public.media where id = $1 returning id", [row.id]);
    expect(del).toHaveLength(1);
  });
});
