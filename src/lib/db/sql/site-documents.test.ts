/**
 * صور الكشفية في وثيقة الصيانة العامة (20261216121500_site_documents.sql): token_document_photos تتحقق من
 * الرمز وترجع صور تلك الوثيقة وحدها من نوع document_photo، ولا تكشف ملفاً آخر في media.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import { CONSENT, createTeam, idempotencyKey, newCustomer, setGeneralPrice, type Team } from "./fixtures";

let t: TestDb;
let team: Team;

beforeAll(async () => {
  t = await createTestDb();
  team = await createTeam(t);
  await setGeneralPrice(t, team.leader.actor, "labor", "electrical-check", null, 15000);
}, 60_000);

afterAll(async () => {
  await t?.close();
});

async function media(kind: string, bucket: string, tag: string): Promise<string> {
  const rows = await t.query<{ id: string }>(
    "insert into public.media (bucket, path, alt, kind) values ($1, $2, 'صورة', $3) returning id",
    [bucket, `${tag}-${Math.random().toString(36).slice(2)}.webp`, kind],
  );
  return rows[0].id;
}

async function deliveredWithPhotos(photos: unknown) {
  const customer = await newCustomer(t);
  const date = await t.query<{ d: string }>(
    `select to_char(d, 'YYYY-MM-DD') as d from generate_series(public.riyadh_date() + 2, public.riyadh_date() + 9, interval '1 day') as d
     where extract(dow from d) <> 5 limit 1`,
  );
  const rows = await t.run<{ id: string }>(customer.actor, "select id from public.submit_order($1::jsonb)", [
    JSON.stringify({
      idempotency_key: idempotencyKey(),
      kind: "booking",
      service_key: "electrical-check",
      service_label: "فحص كهرباء وكمبيوتر",
      services: [{ service_slug: "electrical-check", label: "فحص كهرباء وكمبيوتر" }],
      slot_date: date[0].d,
      slot_time: "16:30",
      consent: CONSENT,
    }),
  ]);
  const id = rows[0].id;
  await t.run(team.supervisor.actor, "select public.approve_request($1, 'cash')", [id]);
  await t.run(team.supervisor.actor, "update public.requests set kashfiya = $2::jsonb where id = $1", [
    id,
    JSON.stringify({ electrical_readings: [{ label: "جهد الشحن", before: "12.1 V", after: "14.2 V" }], photos }),
  ]);
  for (const [from, to] of [["confirmed", "prep"], ["prep", "install"], ["install", "ready"], ["ready", "delivered"]]) {
    await t.run(team.supervisor.actor, "select public.transition_request($1, $2, $3)", [id, from, to]);
  }
  const doc = await t.query<{ token: string }>("select token from public.maintenance_documents where request_id = $1", [id]);
  return doc[0].token;
}

type Photo = { key: string; id: string; bucket: string; path: string };

describe("token_document_photos", () => {
  it("يرجع صورتَي قبل وبعد لوثيقة الرمز وحدها، والزائر ينفّذها", async () => {
    const before = await media("document_photo", "catalog", "before");
    const after = await media("document_photo", "catalog", "after");
    const token = await deliveredWithPhotos([
      { key: "before", label: "قبل", image_url: `media:${before}` },
      { key: "after", label: "بعد", image_url: `media:${after}` },
    ]);
    const rows = await t.run<{ p: Photo[] }>({ role: "anon" }, "select public.token_document_photos($1) as p", [token]);
    expect(rows[0].p.map((p) => [p.key, p.id, p.bucket])).toEqual([
      ["before", before, "catalog"],
      ["after", after, "catalog"],
    ]);
    expect(Object.keys(rows[0].p[0]).sort()).toEqual(["bucket", "id", "key", "path"]);
  });

  it("رمز غير موجود أو فارغ أو طويل لا يرجع شيئاً", async () => {
    for (const token of ["nope", "", "x".repeat(300), "sample"]) {
      const rows = await t.run<{ p: Photo[] }>({ role: "anon" }, "select public.token_document_photos($1) as p", [token]);
      expect(rows[0].p).toEqual([]);
    }
  });

  it("لا يكشف ملفاً من غير نوع document_photo ولا من وثيقة أخرى، ولا قيمة ليست media:<uuid>", async () => {
    const mine = await media("document_photo", "catalog", "mine");
    const istimara = await media("istimara", "customer", "istimara");
    const other = await media("document_photo", "catalog", "other");
    const token = await deliveredWithPhotos([
      { key: "before", label: "قبل", image_url: `media:${istimara}` },
      { key: "after", label: "بعد", image_url: `media:${mine}` },
    ]);
    await deliveredWithPhotos([{ key: "before", label: "قبل", image_url: `media:${other}` }]);
    const rows = await t.run<{ p: Photo[] }>({ role: "anon" }, "select public.token_document_photos($1) as p", [token]);
    expect(rows[0].p.map((p) => p.id)).toEqual([mine]);

    const odd = await deliveredWithPhotos([
      { key: "before", label: "قبل", image_url: "https://example.com/x.jpg" },
      { key: "after", label: "بعد", image_url: "media:not-a-uuid" },
    ]);
    const none = await t.run<{ p: Photo[] }>({ role: "anon" }, "select public.token_document_photos($1) as p", [odd]);
    expect(none[0].p).toEqual([]);
  });

  it("صلاحية التنفيذ صريحة: الأدوار الثلاثة لا public", async () => {
    const rows = await t.query<{ anon: boolean; pub: boolean }>(
      "select has_function_privilege('anon', 'public.token_document_photos(text)', 'execute') as anon, has_function_privilege('public', 'public.token_document_photos(text)', 'execute') as pub",
    );
    expect(rows[0]).toEqual({ anon: true, pub: false });
  });
});
