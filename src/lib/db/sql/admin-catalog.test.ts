/**
 * الكتالوج في لوحة التحكم (برومت v3.0 §5.6): الكتابة المباشرة بجلسة الموظف تحرسها RLS، وكل تعديل نسخة في
 * content_versions، و restore_catalog_version يعيد النسخة السابقة بتحقق صلاحيته بنفسه. أعمدة شحن القطعة
 * للقائد وحده حتى بالاسترجاع. الأعراض ولمبات الطبلون يكتبها edit_catalog أيضاً.
 */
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
  editor = await createStaff(t, `cat${Date.now()}`, "supervisor", ["edit_catalog"]);
  plain = await createStaff(t, `plain${Date.now()}`, "supervisor", ["approve", "edit_content"]);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

async function lastVersion(table: string, key: string) {
  const rows = await t.query<{ id: number; before: unknown; after: unknown }>(
    "select id, before, after from public.content_versions where table_name = $1 and row_key = $2 order by id desc limit 1",
    [table, key],
  );
  return rows[0];
}

describe("مرادفات القطعة: تعديل ثم استرجاع", () => {
  it("تعديل المرادفات نسخة بقديمها، والاسترجاع يعيدها ويسجّل نسخة جديدة", async () => {
    const before = (await t.query<{ synonyms: string[] }>("select synonyms from public.part_types where key = 'alternator'"))[0].synonyms;
    await t.run(editor.actor, "update public.part_types set synonyms = $1 where key = 'alternator'", [["دينمو", "مرادف تجربة"]]);
    const v = await lastVersion("part_types", "alternator");
    expect((v.before as { synonyms: string[] }).synonyms).toEqual(before);
    const res = await t.run<{ r: { op: string; row_key: string } }>(editor.actor, "select public.restore_catalog_version($1) as r", [v.id]);
    expect(res[0].r).toMatchObject({ op: "update", row_key: "alternator" });
    const after = (await t.query<{ synonyms: string[] }>("select synonyms from public.part_types where key = 'alternator'"))[0].synonyms;
    expect(after).toEqual(before);
    const again = await lastVersion("part_types", "alternator");
    expect(again.id).toBeGreaterThan(v.id);
  });

  it("إضافة صف ثم استرجاعها تحذفه، وحذفه ثم استرجاعه يعيده", async () => {
    await t.run(editor.actor, "insert into public.search_aliases (term, target_kind, target, hidden) values ('كلمة تجربة', 'category', 'electrical', true)");
    const ins = await lastVersion("search_aliases", "كلمة تجربة");
    const del = await t.run<{ r: { op: string } }>(editor.actor, "select public.restore_catalog_version($1) as r", [ins.id]);
    expect(del[0].r.op).toBe("delete");
    expect(await t.query("select 1 from public.search_aliases where term = 'كلمة تجربة'")).toHaveLength(0);

    await t.run(editor.actor, "insert into public.out_of_scope_terms (term, sort) values ('تجربة خارج', 99)");
    await t.run(editor.actor, "delete from public.out_of_scope_terms where term = 'تجربة خارج'");
    const dv = await lastVersion("out_of_scope_terms", "تجربة خارج");
    const back = await t.run<{ r: { op: string } }>(editor.actor, "select public.restore_catalog_version($1) as r", [dv.id]);
    expect(back[0].r.op).toBe("insert");
    expect(await t.query("select sort from public.out_of_scope_terms where term = 'تجربة خارج'")).toEqual([{ sort: 99 }]);
  });
});

describe("الصلاحيات", () => {
  it("من بلا edit_catalog لا يكتب ولا يسترجع، والزائر لا ينفذ الدالة", async () => {
    const none = await t.run(plain.actor, "update public.part_systems set hint = 'x' where key = 'electrical' returning key");
    expect(none).toHaveLength(0);
    const v = await lastVersion("part_types", "alternator");
    const denied = await errorOf(t.run(plain.actor, "select public.restore_catalog_version($1)", [v.id]));
    expect(denied.message).toBe("forbidden");
    const anon = await errorOf(t.run({ role: "anon" }, "select public.restore_catalog_version($1)", [v.id]));
    expect(anon.code).toBe("42501");
  });

  it("جدول خارج الكتالوج (السياسات) لا يُسترجع بهذه الدالة", async () => {
    await t.run(leader.actor, "update public.policies set body = 'نص' where slug = 'shipping'");
    const v = await lastVersion("policies", "shipping");
    const denied = await errorOf(t.run(leader.actor, "select public.restore_catalog_version($1)", [v.id]));
    expect(denied.message).toBe("forbidden");
  });

  it("أعمدة شحن القطعة للقائد: المشرف لا يعدّلها مباشرة ولا يغيّرها الاسترجاع", async () => {
    const direct = await errorOf(t.run(editor.actor, "update public.part_types set ship_policy = 'freight' where key = 'alternator'"));
    expect(direct.message).toBe("leader_only");
    await t.run(leader.actor, "update public.part_types set ship_policy = 'freight', name = 'دينمو (قائد)' where key = 'alternator'");
    await t.run(editor.actor, "update public.part_types set name = 'دينمو (مشرف)' where key = 'alternator'");
    const v = await lastVersion("part_types", "alternator");
    // نسخة المشرف قبلها كانت ship_policy=freight؛ نسخة القائد قبلها ship (والمشرف يسترجعها)
    const leaderVersion = (
      await t.query<{ id: number }>(
        "select id from public.content_versions where table_name = 'part_types' and row_key = 'alternator' and after ->> 'ship_policy' = 'freight' and before ->> 'ship_policy' <> 'freight' order by id desc limit 1",
      )
    )[0];
    await t.run(editor.actor, "select public.restore_catalog_version($1)", [leaderVersion.id]);
    const row = (await t.query<{ ship_policy: string; name: string }>("select ship_policy, name from public.part_types where key = 'alternator'"))[0];
    expect(row.ship_policy).toBe("freight");
    expect(row.name).not.toBe("دينمو (مشرف)");
    expect(v.id).toBeGreaterThan(0);
  });
});

describe("الأعراض ولمبات الطبلون", () => {
  it("من له edit_catalog (بلا edit_content) يعدّلها، ومن له edit_content وحده يعدّلها أيضاً", async () => {
    const a = await t.run(editor.actor, "update public.symptoms set note = note where id = (select id from public.symptoms limit 1) returning id");
    expect(a).toHaveLength(1);
    const b = await t.run(plain.actor, "update public.dash_lights set action = action where id = (select id from public.dash_lights limit 1) returning id");
    expect(b).toHaveLength(1);
  });
});
