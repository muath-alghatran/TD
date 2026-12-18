// إنشاء حساب القائد الأول في Supabase أو استعادته (يشغّله .github/workflows/create-leader.yml فقط).
// كلمة المرور الأولى من سرّ المالك LEADER_INITIAL_PASSWORD، والمفتاح السري يُجلب وقت التشغيل من
// واجهة إدارة Supabase بالرمز SUPABASE_ACCESS_TOKEN. لا يُطبع أي سرّ، ويُخفى في سجل GitHub احتياطاً.

import { readFileSync } from "node:fs";

const env = process.env;
const ref = env.SUPABASE_PROJECT_REF;
const accessToken = env.SUPABASE_ACCESS_TOKEN;
const password = env.LEADER_INITIAL_PASSWORD;

/**
 * مصدر الطلب: حقول التشغيل اليدوي (workflow_dispatch)، أو ملف الطلب scripts/ops/leader-account.json
 * حين يُشغَّل بالدفع على الفرع. زر «Run workflow» لا يظهر في GitHub إلا لملف على الفرع الافتراضي،
 * فالتشغيل قبل الدمج يكون بتعديل ملف الطلب (القرار 327). الملف بلا أسرار: كلمة المرور من السرّ وحده.
 */
function readRequest() {
  if (env.GITHUB_EVENT_NAME !== "push") {
    return { username: env.LEADER_USERNAME, displayName: env.LEADER_DISPLAY_NAME, resetMfa: env.LEADER_RESET_MFA === "true" };
  }
  const file = JSON.parse(readFileSync(new URL("./leader-account.json", import.meta.url), "utf8"));
  if (file.run !== true) {
    console.log("::notice::ملف الطلب فيه run=false: لم يُطلب إنشاء الحساب، ولم يتغير شيء.");
    process.exit(0);
  }
  return { username: file.username, displayName: file.display_name, resetMfa: file.reset_mfa === true };
}

const request = readRequest();
const username = String(request.username ?? "").trim().toLowerCase();
const displayName = String(request.displayName ?? "").trim().slice(0, 60) || "القائد";
const resetMfa = request.resetMfa;

/** نطاق محجوز لا يستقبل بريداً (RFC 2606)، فلا رابط استعادة يذهب لأحد */
const STAFF_EMAIL_DOMAIN = "staff.trustdrive.invalid";

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

if (!ref || !accessToken) fail("السرّان SUPABASE_PROJECT_REF و SUPABASE_ACCESS_TOKEN مطلوبان (البرومت §7 الخطوة 2).");
if (!password) fail("السرّ LEADER_INITIAL_PASSWORD غير موجود: أضفه في GitHub ← Settings ← Secrets and variables ← Actions.");
if (password.length < 12) fail("كلمة المرور الأولى أقصر من 12 حرفاً.");
if (!/^[a-z0-9._-]{3,32}$/.test(username)) fail("اسم المستخدم: من 3 إلى 32 حرفاً لاتينياً صغيراً أو رقماً أو . _ -");

const email = `${username}@${STAFF_EMAIL_DOMAIN}`;

async function call(url, init = {}, expect = [200, 201, 204]) {
  const res = await fetch(url, init);
  if (!expect.includes(res.status)) {
    const body = await res.text().catch(() => "");
    // نص الخطأ من الخادم لا يحمل أسراراً، ونقصّه احتياطاً
    fail(`${init.method ?? "GET"} ${new URL(url).pathname} ← ${res.status} ${body.slice(0, 300)}`);
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function secretKey() {
  const keys = await call(`https://api.supabase.com/v1/projects/${ref}/api-keys?reveal=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!Array.isArray(keys)) fail("ردّ غير متوقع من واجهة إدارة Supabase.");
  const found =
    keys.find((k) => k.type === "secret" && k.api_key) ?? keys.find((k) => k.name === "service_role" && k.api_key);
  if (!found) fail("ما وُجد مفتاح سري للمشروع.");
  console.log(`::add-mask::${found.api_key}`);
  return found.api_key;
}

const key = await secretKey();
const base = `https://${ref}.supabase.co`;
const isJwt = key.split(".").length === 3;
const headers = {
  apikey: key,
  ...(isJwt ? { Authorization: `Bearer ${key}` } : {}),
  "Content-Type": "application/json",
};

async function findUserByEmail() {
  for (let page = 1; page <= 20; page++) {
    const data = await call(`${base}/auth/v1/admin/users?page=${page}&per_page=200`, { headers });
    const users = data?.users ?? [];
    const hit = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (hit) return hit;
    if (users.length < 200) return null;
  }
  return null;
}

const existing = await findUserByEmail();
let userId;
if (existing) {
  userId = existing.id;
  await call(`${base}/auth/v1/admin/users/${userId}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ password, user_metadata: { display_name: displayName } }),
  });
  console.log("الحساب موجود: أُعيدت كلمة المرور الأولى، وأول دخول يطلب تغييرها.");
} else {
  const created = await call(`${base}/auth/v1/admin/users`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { display_name: displayName } }),
  });
  userId = created?.id;
  if (!userId) fail("ما رجع معرّف الحساب الجديد.");
  console.log("أُنشئ حساب القائد.");
}

if (resetMfa) {
  const factors = await call(`${base}/auth/v1/admin/users/${userId}/factors`, { headers });
  for (const factor of Array.isArray(factors) ? factors : []) {
    await call(`${base}/auth/v1/admin/users/${userId}/factors/${factor.id}`, { method: "DELETE", headers });
  }
  console.log(`حُذف ${Array.isArray(factors) ? factors.length : 0} من عوامل تطبيق التحقق.`);
}

// جدول staff يأتي من الترحيلات: شغّل «DB trial» أولاً إن رجع هنا 404
const now = new Date().toISOString();
await call(`${base}/rest/v1/staff?on_conflict=id`, {
  method: "POST",
  headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
  body: JSON.stringify({
    id: userId,
    username,
    display_name: displayName,
    role: "leader",
    active: true,
    must_change_password: true,
    mfa_required: true,
    // استعادة الحساب تخرج كل الجلسات القديمة
    sessions_revoked_at: existing ? now : null,
    failed_attempts: 0,
    locked_until: null,
  }),
});

await call(`${base}/rest/v1/activity_log`, {
  method: "POST",
  headers: { ...headers, Prefer: "return=minimal" },
  body: JSON.stringify({
    actor_id: null,
    actor_type: "system",
    action: existing ? "leader_reset" : "leader_created",
    entity: "staff",
    entity_id: userId,
    before: null,
    after: { username, role: "leader", reset_mfa: resetMfa },
  }),
});

console.log(`تم. اسم المستخدم: ${username}. الدخول من رابط اللوحة، ثم تغيير كلمة المرور وتفعيل تطبيق التحقق.`);
