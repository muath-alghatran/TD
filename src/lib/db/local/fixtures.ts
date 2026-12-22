import "server-only";
/**
 * بيانات اختبار للقاعدة المحلية وحدها (التطوير والاختبار) — لا تدخل supabase/seed.sql ولا مشروع
 * Supabase، وكل قيمها للتجربة لا أسعار ولا ناقلين ولا رسوم حقيقية:
 *   - أرقام جوال اختبار 0500000001 إلى 0500000009 بكود ثابت 123456 (يقرؤها الدخول المحلي).
 *   - موظفون بكلمات مرور تطوير محلي للاختبار فقط: القائد (بسر تطبيق تحقق ثابت)، ومشرف بكل الصلاحيات
 *     القابلة للمنح، ومشرف بلا الاسترداد، ومشرف أول دخول يُطلب منه تغيير كلمة المرور.
 *   - مناطق رسوم اختبار بشرائح طرود ونقل مدن، وناقل اختبار بمواعيد استلام من المصدرين، ومدن مفعّلة
 *     (جازان ورفحاء والرياض) برموز الناقل ومدد الشحن.
 *   - كرتون افتراضي للشمعة (70×40×35 من مثال الملحق أ) وللدينمو، والبطارية تبقى «المركز فقط».
 *   - أسعار قليلة بحساب القائد عبر set_price: دينمو وكالة عام وتخصيصه لجيل لاندكروزر J200، وشمعة
 *     وكالة، وشغل يد الميزان، وطقم مفاتيح، وعرض تصفية. وكمية دينمو وكالة في مخزون حائل.
 * المعرّفات ثابتة، فتبقى جلسة التطوير صالحة بعد إعادة تشغيل الخادم (القاعدة في الذاكرة تُبنى من جديد).
 */
import type { Actor } from "../exec/types";
import type { GrantablePermission, PriceItemType, StaffRole } from "../types";
import type { LocalQuery } from "./instance";
import { hashLocalPassword } from "./password";

/** كود التحقق الثابت لأرقام الاختبار */
export const LOCAL_TEST_CODE = "123456";

export const LOCAL_TEST_PHONES = [
  "0500000001",
  "0500000002",
  "0500000003",
  "0500000004",
  "0500000005",
  "0500000006",
  "0500000007",
  "0500000008",
  "0500000009",
] as const;

export function isLocalTestPhone(phone: string): boolean {
  return (LOCAL_TEST_PHONES as readonly string[]).includes(phone);
}

/** معرّف حساب رقم الاختبار في auth.users (ثابت لكل رقم) */
export function localTestUserId(phone: string): string | null {
  const index = (LOCAL_TEST_PHONES as readonly string[]).indexOf(phone);
  return index < 0 ? null : `00000000-0000-4000-8000-0000000c${String(index + 1).padStart(4, "0")}`;
}

/** الجوال بصيغة auth.users في Supabase (بلا +): 0500000001 ← 966500000001 */
export function authPhone(phone: string): string {
  return `966${phone.slice(1)}`;
}

/** بريد الموظف الاصطناعي (القرار 315): نطاق محجوز لا يستقبل بريداً */
export const STAFF_EMAIL_DOMAIN = "staff.trustdrive.invalid";

export function staffEmail(username: string): string {
  return `${username}@${STAFF_EMAIL_DOMAIN}`;
}

/** سر تطبيق التحقق الثابت لقائد الاختبار (base32) — للتطوير المحلي فقط */
export const LOCAL_LEADER_TOTP_SECRET = "ORSC23DPMNQWYLLMMVQWIZLSFV2G65DQ";

export interface LocalStaffFixture {
  id: string;
  username: string;
  display_name: string;
  role: StaffRole;
  /** كلمة مرور تطوير محلي للاختبار فقط — لا تُقبل في Supabase */
  password: string;
  permissions: readonly GrantablePermission[];
  must_change_password: boolean;
  mfa_required: boolean;
  /** سر تطبيق التحقق المفعّل، أو null بلا تطبيق مسجّل */
  totp_secret: string | null;
}

const ALL_GRANTABLE: readonly GrantablePermission[] = [
  "approve",
  "confirm_payment",
  "cancel",
  "refund",
  "ship",
  "edit_content",
  "edit_catalog",
  "view_full_phone",
  "reports",
];

/** كلمات المرور هنا للاختبار المحلي وحده (القاعدة في الذاكرة)، وليست حسابات حقيقية */
export const LOCAL_STAFF: readonly LocalStaffFixture[] = [
  {
    id: "00000000-0000-4000-8000-00000000a001",
    username: "leader",
    display_name: "القائد (اختبار)",
    role: "leader",
    password: "local-test-leader",
    permissions: [],
    must_change_password: false,
    mfa_required: true,
    totp_secret: LOCAL_LEADER_TOTP_SECRET,
  },
  {
    id: "00000000-0000-4000-8000-00000000a002",
    username: "supervisor",
    display_name: "مشرف (اختبار)",
    role: "supervisor",
    password: "local-test-supervisor",
    permissions: ALL_GRANTABLE,
    must_change_password: false,
    mfa_required: false,
    totp_secret: null,
  },
  {
    id: "00000000-0000-4000-8000-00000000a003",
    username: "supervisor2",
    display_name: "مشرف بلا استرداد (اختبار)",
    role: "supervisor",
    password: "local-test-supervisor2",
    permissions: ["approve", "confirm_payment", "cancel", "ship", "reports"],
    must_change_password: false,
    mfa_required: false,
    totp_secret: null,
  },
  {
    id: "00000000-0000-4000-8000-00000000a004",
    username: "newsup",
    display_name: "مشرف جديد (اختبار)",
    role: "supervisor",
    password: "local-test-newsup",
    permissions: ["approve"],
    must_change_password: true,
    mfa_required: false,
    totp_secret: null,
  },
];

export function localStaff(username: string): LocalStaffFixture | null {
  return LOCAL_STAFF.find((s) => s.username === username) ?? null;
}

/** جلسة قائد الاختبار بمستوى aal2 (للاختبارات والبيانات المحلية) */
export function localLeaderActor(): Actor {
  const leader = LOCAL_STAFF[0];
  return { role: "authenticated", sub: leader.id, aal: "aal2", email: staffEmail(leader.username) };
}

/** المدن المفعّلة للتوصيل في الاختبار */
export const LOCAL_ACTIVE_CITIES = ["jazan", "rafha", "riyadh"] as const;

/** الناقل الوحيد في الاختبار */
export const LOCAL_TEST_CARRIER = "test-carrier";

export interface LocalPriceFixture {
  item_type: PriceItemType;
  item_ref: string;
  grade: string | null;
  generation_id: string | null;
  price: number;
  warranty_months: number | null;
}

/** أسعار الاختبار بالهللة (قيم تجربة لا أسعار المركز) */
export const LOCAL_PRICES: readonly LocalPriceFixture[] = [
  { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: null, price: 85000, warranty_months: 6 },
  { item_type: "part", item_ref: "alternator", grade: "agency", generation_id: "toyota-land-cruiser-j200", price: 120000, warranty_months: null },
  { item_type: "part", item_ref: "headlamp", grade: "agency", generation_id: null, price: 45000, warranty_months: null },
  { item_type: "labor", item_ref: "alignment", grade: null, generation_id: null, price: 15000, warranty_months: null },
  { item_type: "key_set", item_ref: "toyota-land-cruiser-j200-smart", grade: null, generation_id: null, price: 95000, warranty_months: 12 },
  { item_type: "tasfiya", item_ref: "landcruiser-2008-2015", grade: "agency", generation_id: null, price: 180000, warranty_months: null },
];

/** الشحن ومخزون حائل — بصلاحية المالك وبلا نسخ محتوى ولا سجل نشاط (td.seeding) */
const SHIPPING_SQL = /* sql */ `
select set_config('td.seeding', 'on', false);

insert into public.fee_zones (id, name, sort) values
  ('test-north', 'الشمال (اختبار)', 1),
  ('test-central', 'الوسط (اختبار)', 2),
  ('test-south', 'الجنوب (اختبار)', 3)
on conflict do nothing;

insert into public.shipping_rates (fee_zone_id, lane, max_weight_kg, fee) values
  ('test-north', 'parcel', 5, 3000), ('test-north', 'parcel', 10, 4000), ('test-north', 'parcel', 20, 5500),
  ('test-north', 'parcel', 30, 7500), ('test-north', 'freight', 200, 25000),
  ('test-central', 'parcel', 5, 2500), ('test-central', 'parcel', 10, 3500), ('test-central', 'parcel', 20, 5000),
  ('test-central', 'parcel', 30, 7000), ('test-central', 'freight', 200, 22000),
  ('test-south', 'parcel', 5, 3500), ('test-south', 'parcel', 10, 4500), ('test-south', 'parcel', 20, 6000),
  ('test-south', 'parcel', 30, 8000), ('test-south', 'freight', 200, 28000)
on conflict do nothing;

insert into public.carriers (id, name, kind, active, volumetric_divisor) values
  ('test-carrier', 'ناقل اختبار', 'platform', true, 5000)
on conflict do nothing;

insert into public.carrier_pickups (carrier_id, origin_id, pickup_time, handover) values
  ('test-carrier', 'hail', '16:30', 'pickup'),
  ('test-carrier', 'riyadh', '16:30', 'dropoff')
on conflict do nothing;

insert into public.cities (id, name_ar, name_en, region, kind, is_remote, sort) values
  ('rafha', 'رفحاء', 'Rafha', 'الحدود الشمالية', 'governorate', true, 12)
on conflict do nothing;

update public.cities set fee_zone_id = 'test-south', carrier_codes = '{"test-carrier": "JZN"}',
  delivery_method = '{"hail": "door", "riyadh": "door"}' where id = 'jazan';
update public.cities set fee_zone_id = 'test-north', carrier_codes = '{"test-carrier": "RAF"}',
  delivery_method = '{"hail": "branch", "riyadh": "branch"}' where id = 'rafha';
update public.cities set fee_zone_id = 'test-central', carrier_codes = '{"test-carrier": "RUH"}',
  delivery_method = '{"hail": "door", "riyadh": "door"}' where id = 'riyadh';
update public.cities set active = true where id in ('jazan', 'rafha', 'riyadh');

insert into public.city_lanes (city_id, origin_id, ship_days_min, ship_days_max) values
  ('jazan', 'hail', 3, 5), ('jazan', 'riyadh', 2, 4),
  ('rafha', 'hail', 2, 3), ('rafha', 'riyadh', 3, 4),
  ('riyadh', 'hail', 2, 3), ('riyadh', 'riyadh', 1, 2)
on conflict do nothing;

update public.part_types set default_box = '{"l": 70, "w": 40, "h": 35, "weight_kg": 5}' where key = 'headlamp';
update public.part_types set default_box = '{"l": 30, "w": 25, "h": 25, "weight_kg": 7}' where key = 'alternator';

insert into public.inventory (sku, part_key, grade, name, qty_hail, available) values
  ('TEST-ALT-AGENCY', 'alternator', 'agency', 'دينمو وكالة (اختبار)', 2, true)
on conflict do nothing;

select set_config('td.seeding', '', false);
`;

/** ما تحتاجه بيانات الاختبار من القاعدة: LocalDb، أو مهايئ psql لعنقود Postgres حقيقي (src/lib/db/compat/psql-db.ts) */
export interface FixtureDb {
  query: LocalQuery;
  exec(sql: string): Promise<void>;
  as<T>(actor: Actor, fn: (q: LocalQuery) => Promise<T>): Promise<T>;
}

export async function applyLocalFixtures(db: FixtureDb): Promise<void> {
  await db.exec("select set_config('td.seeding', 'on', false)");
  try {
    for (const phone of LOCAL_TEST_PHONES) {
      await db.query("insert into auth.users (id, phone) values ($1, $2) on conflict do nothing", [localTestUserId(phone), authPhone(phone)]);
    }
    for (const s of LOCAL_STAFF) {
      await db.query("insert into auth.users (id, email) values ($1, $2) on conflict do nothing", [s.id, staffEmail(s.username)]);
      await db.query(
        `insert into public.staff (id, username, display_name, role, active, must_change_password, mfa_required)
         values ($1, $2, $3, $4, true, $5, $6) on conflict do nothing`,
        [s.id, s.username, s.display_name, s.role, s.must_change_password, s.mfa_required],
      );
      for (const key of s.permissions) {
        await db.query("insert into public.staff_permissions (staff_id, permission_key) values ($1, $2) on conflict do nothing", [s.id, key]);
      }
      await db.query("insert into auth.passwords (user_id, password_hash) values ($1, $2) on conflict do nothing", [
        s.id,
        await hashLocalPassword(s.password),
      ]);
      if (s.totp_secret) {
        await db.query(
          "insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, secret) values ($1, 'تطبيق التحقق', 'totp', 'verified', $2)",
          [s.id, s.totp_secret],
        );
      }
    }
  } finally {
    await db.exec("select set_config('td.seeding', '', false)");
  }
  await db.exec(SHIPPING_SQL);
  await db.as(localLeaderActor(), async (q) => {
    for (const p of LOCAL_PRICES) {
      await q("select 1 from public.set_price($1, $2, $3, $4, $5::jsonb)", [
        p.item_type,
        p.item_ref,
        p.grade,
        p.generation_id,
        JSON.stringify({ price: p.price, warranty_months: p.warranty_months, available: true }),
      ]);
    }
  });
}
