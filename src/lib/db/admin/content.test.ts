/**
 * قراءات وكتابات المحتوى على القاعدة المحلية (PGlite بنفس الترحيلات والـRLS): الأسئلة والسياسات ونصوص
 * السطحة والسجل والاسترجاع، وجلسة المشرف بلا اعتماد، وبلا صلاحية لا كتابة.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { localExecutorFor } from "@/lib/db/exec";
import type { Actor } from "@/lib/db/exec/types";
import { LOCAL_STAFF, localLeaderActor, staffEmail } from "@/lib/db/local/fixtures";
import { localDb, resetLocalDb } from "@/lib/db/local/instance";
import {
  approvePolicy,
  createFaq,
  deleteFaq,
  loadFaq,
  loadPolicies,
  loadTow,
  loadVersions,
  reorderFaq,
  restoreVersion,
  saveFaq,
  savePolicy,
  saveTemplate,
  saveTow,
} from "./content";

const LEADER = localLeaderActor();
const supervisorFixture = LOCAL_STAFF.find((s) => s.username === "supervisor")!;
const noContentFixture = LOCAL_STAFF.find((s) => s.username === "supervisor2")!;
const SUPERVISOR: Actor = { role: "authenticated", sub: supervisorFixture.id, aal: "aal1", email: staffEmail(supervisorFixture.username) };
const NO_CONTENT: Actor = { role: "authenticated", sub: noContentFixture.id, aal: "aal1", email: staffEmail(noContentFixture.username) };

beforeAll(async () => {
  await localDb();
}, 120_000);

afterAll(async () => {
  await resetLocalDb();
});

describe("الأسئلة الشائعة", () => {
  it("إضافة وتعديل وترتيب وحذف، وكلها في السجل، والاسترجاع يرجع المحذوف", async () => {
    const db = localExecutorFor(SUPERVISOR);
    const created = await createFaq(db, { scopes: ["support"], q: "سؤال اختبار؟", a: "جواب أول" });
    expect(created.id).toMatch(/^faq-/);
    expect(created.tags).toContain("content");
    const saved = await saveFaq(db, { id: created.id, scopes: ["support", "home"], q: "سؤال اختبار؟", a: "جواب ثاني" });
    expect(saved.a).toBe("جواب ثاني");

    const all = await loadFaq(db);
    expect(all.at(-1)?.id).toBe(created.id);
    await reorderFaq(db, [created.id, ...all.filter((f) => f.id !== created.id).map((f) => f.id)]);
    expect((await loadFaq(db))[0].id).toBe(created.id);
    await expect(reorderFaq(db, [created.id, "no-such-faq"])).rejects.toMatchObject({ dbMessage: "not_found" });

    await deleteFaq(db, created.id);
    expect((await loadFaq(db)).some((f) => f.id === created.id)).toBe(false);

    const versions = await loadVersions(db, { table: "faq", key: created.id });
    expect(versions.map((v) => v.op)).toEqual(["delete", "update", "update", "insert"]);
    expect(versions[2].changed).toEqual(["scopes", "a"]);
    const del = versions[0];
    const restored = await restoreVersion(db, del.id);
    expect(restored.deleted).toBe(false);
    expect((await loadFaq(db)).find((f) => f.id === created.id)?.a).toBe("جواب ثاني");
    // الإضافة الأولى ترجع بحذف السؤال
    const gone = await restoreVersion(db, versions[3].id);
    expect(gone.deleted).toBe(true);
    expect((await loadFaq(db)).some((f) => f.id === created.id)).toBe(false);
  });

  it("من بلا edit_content لا يكتب", async () => {
    const db = localExecutorFor(NO_CONTENT);
    await expect(createFaq(db, { scopes: ["support"], q: "x؟", a: "y" })).rejects.toBeDefined();
  });
});

describe("السياسات", () => {
  it("المشرف يحفظ المسودة ولا يعتمد، والقائد يعتمد بنسخة رآها فقط، والتعديل بعده مسودة جديدة", async () => {
    const sup = localExecutorFor(SUPERVISOR);
    const leader = localExecutorFor(LEADER);
    const empty = (await loadPolicies(sup)).find((p) => p.slug === "returns")!;
    await expect(approvePolicy(leader, { slug: "returns", version: empty.version })).rejects.toMatchObject({ dbMessage: "policy_empty" });

    const draft = await savePolicy(sup, { slug: "returns", title: empty.title, body: "نص تجريبي" });
    expect(draft.status).toBe("draft");
    expect(draft.version).toBe(empty.version + 1);
    await expect(approvePolicy(sup, { slug: "returns", version: draft.version })).rejects.toBeDefined();
    await expect(approvePolicy(leader, { slug: "returns", version: draft.version - 1 })).rejects.toMatchObject({ dbMessage: "version_changed" });

    const approved = await approvePolicy(leader, { slug: "returns", version: draft.version });
    expect(approved.status).toBe("approved");
    expect(approved.tags).toEqual(["policies"]);

    const edited = await savePolicy(sup, { slug: "returns", title: empty.title, body: "نص تجريبي معدّل" });
    expect(edited.status).toBe("draft");
    expect(edited.approved_at).toBeNull();

    // استرجاع النص السابق يرجع مسودة بنسخة جديدة
    const versions = await loadVersions(sup, { table: "policies", key: "returns" });
    const lastTextChange = versions.find((v) => v.changed.includes("body") && v.after?.body === "نص تجريبي معدّل")!;
    await restoreVersion(sup, lastTextChange.id);
    const now = (await loadPolicies(sup)).find((p) => p.slug === "returns")!;
    expect(now.body).toBe("نص تجريبي");
    expect(now.status).toBe("draft");
  });
});

describe("نصوص السطحة وقوالب الرسائل", () => {
  it("تُحفظ الأعمدة الثلاثة وتُسجَّل نسخة، والاسترجاع يرجعها", async () => {
    const db = localExecutorFor(SUPERVISOR);
    const before = (await loadTow(db))!;
    const saved = await saveTow(db, { tow_policy: before.tow_policy, tow_scope: "نطاق تجريبي", tow_excludes: before.tow_excludes });
    expect(saved.tags).toEqual(["content", "settings"]);
    const [v] = await loadVersions(db, { table: "site" });
    expect(v.changed).toEqual(["tow_scope"]);
    await restoreVersion(db, v.id);
    expect((await loadTow(db))!.tow_scope).toBe(before.tow_scope);
  });

  it("القالب يُحفظ بنسخة سابقة، وقالب غير موجود not_found", async () => {
    const db = localExecutorFor(SUPERVISOR);
    const t = await saveTemplate(db, { key: "ready_for_pickup", name: "جاهز للاستلام", body: "هلا {name} طلبك {service} جاهز" });
    expect(t.body).toContain("{service}");
    await expect(saveTemplate(db, { key: "nope", name: "اسم القالب", body: "نص الرسالة" })).rejects.toMatchObject({ dbMessage: "not_found" });
    const [v] = await loadVersions(db, { table: "message_templates", key: "ready_for_pickup" });
    expect(v.changed).toContain("body");
  });
});
