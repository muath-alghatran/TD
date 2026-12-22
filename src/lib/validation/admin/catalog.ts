/**
 * مواصفة موارد الكتالوج في لوحة التحكم (برومت v3.0 §5.6) وتحققها (خطة v3.0 §8: zod أولاً في الخادم، ثم الجلسة،
 * ثم القاعدة). مصدر واحد لكل مورد: حقوله وقيودها (مطابقة لقيود الجداول في 20261216100100_content.sql) تغذي
 * التحقق والنموذج والقائمة معاً، فلا تتباعد. بلا server-only: المتصفح يستعمل المواصفة والتحقق نفسيهما.
 * بلا أسعار أبداً: الأسعار والضمان للقائد في قسم الأسعار.
 */
import { z } from "zod";
import type { ContentTable } from "@/lib/db/content/tables";

/* ───────────── الأشكال ───────────── */

export type FieldKind = "text" | "textarea" | "int" | "bool" | "select" | "tags";

/** من أين تأتي خيارات حقل الاختيار حين لا تكون ثابتة */
export type OptionSource = "systems" | "categories" | "zones" | "services" | "vehicles" | "generations";

export interface Option {
  value: string;
  label: string;
}

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** إلزامي (غير فارغ). غير الإلزامي النصي يُحفظ null إن كان nullable وإلا نصاً فارغاً */
  required?: boolean;
  nullable?: boolean;
  hint?: string;
  placeholder?: string;
  options?: readonly Option[];
  source?: OptionSource;
  /** int: الحدّان. text: الحد الأقصى للطول في max */
  min?: number;
  max?: number;
  pattern?: RegExp;
  patternMessage?: string;
  /** حقل صورة: يُختار من مكتبة الصور أو يُرفع (قيمته «/media/<معرّف>» أو مسار أو رابط) */
  image?: boolean;
  /** لا يتغير بعد الإنشاء (المفتاح أو الصلة البنيوية): يظهر للقراءة في التعديل */
  lock?: boolean;
  /** يُعرض ولا يُكتب أبداً (من القائد أو من الكود) */
  readonly?: boolean;
  /** اتجاه لاتيني للمفاتيح والروابط */
  ltr?: boolean;
}

export type CatalogGroup = "parts" | "vehicles" | "keys" | "booking" | "offers";

export const CATALOG_GROUPS: readonly { key: CatalogGroup; label: string }[] = [
  { key: "parts", label: "القطع" },
  { key: "vehicles", label: "السيارات" },
  { key: "keys", label: "أطقم المفاتيح" },
  { key: "booking", label: "الحجز والتشخيص" },
  { key: "offers", label: "عروض التصفية" },
];

export interface ResourceDef {
  /** مفتاح المسار /catalog/<key> */
  key: string;
  table: ContentTable;
  group: CatalogGroup;
  label: string;
  singular: string;
  description: string;
  /** عمود المفتاح الأساسي (يطابق row_key في content_versions) */
  pk: string;
  /** العمود الذي يسمّي الصف في العناوين والتأكيدات */
  title: string;
  fields: readonly FieldDef[];
  /** أعمدة القائمة بالترتيب (غير العنوان) */
  columns: readonly string[];
  /** حقول الاختيار والنشر التي تصير مرشحات في القائمة */
  filters: readonly string[];
  /** حقول البحث النصي */
  search: readonly string[];
  /** حقل النشر للشارة (published أو enabled) */
  status?: "published" | "enabled";
  canCreate: boolean;
  canDelete: boolean;
  /** الترتيب الافتراضي */
  order: readonly string[];
  /** ملاحظة تحت العنوان في صفحة التعديل */
  note?: string;
}

/* ───────────── ثوابت الخيارات ───────────── */

const KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const KEY_MESSAGE = "حروف لاتينية صغيرة وأرقام وشرطة فقط، بلا مسافات";
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
void TIME;

export const BODY_OPTIONS: readonly Option[] = [
  { value: "sedan-small", label: "سيدان صغيرة" },
  { value: "sedan-mid", label: "سيدان متوسطة" },
  { value: "sedan-large", label: "سيدان كبيرة" },
  { value: "hatchback", label: "هاتشباك" },
  { value: "suv-small", label: "SUV صغير" },
  { value: "suv-mid", label: "SUV متوسط" },
  { value: "suv-large", label: "SUV كبير" },
  { value: "pickup", label: "بيك أب" },
  { value: "pickup-large", label: "بيك أب كبير" },
  { value: "van", label: "فان" },
];

const SERVICE_ICONS: readonly Option[] = ["zap", "battery", "cog", "gauge", "sparkles", "key", "snowflake", "crosshair", "scanSearch", "wrench"].map((v) => ({ value: v, label: v }));
const SYSTEM_ICONS: readonly Option[] = ["zap", "snowflake", "spring", "cog"].map((v) => ({ value: v, label: v }));

const SPECIALTY: readonly Option[] = [
  { value: "alignment", label: "ميزان وعضلات السيارة" },
  { value: "electrical", label: "كهرباء" },
];

export const SCOPE_NOTES: readonly Option[] = [
  { value: "inside_engine", label: "داخل المكينة" },
  { value: "inside_gearbox", label: "داخل القير" },
  { value: "body", label: "قطع البدي" },
  { value: "borderline", label: "حدّية: بانتظار قرار المالك" },
];

const key = (extra: Partial<FieldDef> = {}): FieldDef => ({
  key: "key",
  label: "المفتاح",
  kind: "text",
  required: true,
  lock: true,
  ltr: true,
  max: 64,
  pattern: KEY_PATTERN,
  patternMessage: KEY_MESSAGE,
  hint: "معرّف تقني ثابت: لا يتغير بعد الإضافة",
  ...extra,
});

const sort: FieldDef = { key: "sort", label: "الترتيب", kind: "int", min: 0, max: 100000, hint: "الأصغر يظهر أول" };

const published = (label = "منشور", hint?: string): FieldDef => ({ key: "published", label, kind: "bool", hint });

const url = (k: string, label: string): FieldDef => ({
  key: k,
  label,
  kind: "text",
  nullable: true,
  ltr: true,
  max: 500,
  image: true,
  placeholder: "/media/…",
  hint: "اختر من مكتبة الصور أو ارفع صورة جديدة بنص بديل، أو اكتب مساراً أو رابطاً",
  pattern: /^(\/|https:\/\/)\S+$/,
  patternMessage: "لازم يبدأ بـ / أو https:// بلا مسافات",
});

/* ───────────── الموارد ───────────── */

export const CATALOG_RESOURCES: readonly ResourceDef[] = [
  {
    key: "types",
    table: "part_types",
    group: "parts",
    label: "أنواع القطع",
    singular: "نوع قطعة",
    description: "الاسم والمرادفات ونقطة المخطط والنشر وملاحظة النطاق. القطع الحدّية تبقى غير منشورة حتى يقرر المالك.",
    pk: "key",
    title: "name",
    fields: [
      key(),
      { key: "name", label: "الاسم", kind: "text", required: true, max: 80, hint: "كما يقوله السوق" },
      { key: "category_key", label: "الفئة", kind: "select", required: true, source: "categories" },
      { key: "system", label: "النظام", kind: "select", nullable: true, source: "systems", hint: "فارغ لغير المنشور" },
      { key: "synonyms", label: "المرادفات", kind: "tags", hint: "كتابات أخرى يبحث بها الناس، كل مرادف في سطر أو افصلها بفاصلة" },
      { key: "common", label: "قطعة شائعة", kind: "bool", hint: "تظهر في الشائع أول القائمة" },
      { key: "zone_id", label: "نقطة المخطط", kind: "select", nullable: true, source: "zones", hint: "نقطتها الأساسية في مخطط السيارة" },
      { key: "near_zone_id", label: "المنطقة القريبة", kind: "select", nullable: true, source: "zones", hint: "تُضاء منطقتها حين لا ترسم القطعة نفسها" },
      { key: "glyph", label: "الشكل", kind: "text", nullable: true, max: 40, ltr: true },
      url("image_url", "الصورة"),
      published("منشور", "القطع الحدّية (الكلتش، جنزير وسير التيمن، المرايات والزجاج، الكفرات والجنوط) غير منشورة حتى يقرر المالك"),
      { key: "scope_note", label: "ملاحظة النطاق", kind: "select", nullable: true, options: SCOPE_NOTES, hint: "لماذا النوع غير منشور (إن كان كذلك). بحثه يعطي رسالة خارج النطاق" },
      sort,
    ],
    columns: ["category_key", "system", "common", "published"],
    filters: ["category_key", "system", "published", "scope_note"],
    search: ["name", "key", "synonyms"],
    status: "published",
    canCreate: true,
    canDelete: true,
    order: ["category_key", "sort", "key"],
    note: "أعمدة الشحن (الكرتون وسياسة الشحن والكرتون المستقل وموافقة الناقل والإعفاء من رقم الهيكل) للقائد في شاشتي الرسوم والإعدادات، وتظهر هنا للقراءة فقط.",
  },
  {
    key: "categories",
    table: "part_categories",
    group: "parts",
    label: "الفئات",
    singular: "فئة",
    description: "فئات القطع ونظام كل فئة. الفئة غير المنشورة ليست في المتجر.",
    pk: "key",
    title: "name",
    fields: [
      key(),
      { key: "name", label: "الاسم", kind: "text", required: true, max: 80 },
      { key: "system", label: "النظام", kind: "select", nullable: true, source: "systems", hint: "فارغ = الفئة خارج المتجر" },
      published(),
      sort,
    ],
    columns: ["system", "published", "sort"],
    filters: ["system", "published"],
    search: ["name", "key"],
    status: "published",
    canCreate: true,
    canDelete: true,
    order: ["sort", "key"],
  },
  {
    key: "systems",
    table: "part_systems",
    group: "parts",
    label: "الأنظمة",
    singular: "نظام",
    description: "الأنظمة الأربعة: الكهرباء، التكييف، الميزان وعضلات السيارة، الميكانيكا العامة. الاسم والتلميح والترتيب.",
    pk: "key",
    title: "name",
    fields: [
      key(),
      { key: "name", label: "الاسم", kind: "text", required: true, max: 60 },
      { key: "hint", label: "التلميح", kind: "text", required: true, max: 120, hint: "سطر قصير تحت الاسم" },
      { key: "icon", label: "الأيقونة", kind: "select", required: true, options: SYSTEM_ICONS },
      sort,
    ],
    columns: ["hint", "sort"],
    filters: [],
    search: ["name", "key", "hint"],
    canCreate: false,
    canDelete: false,
    order: ["sort", "key"],
    note: "الأنظمة أربعة ثابتة في تصميم الموقع: تعدّل أسماءها وتلميحاتها وترتيبها فقط.",
  },
  {
    key: "aliases",
    table: "search_aliases",
    group: "parts",
    label: "كلمات البحث",
    singular: "كلمة بحث",
    description: "كلمة يكتبها العميل ووجهتها: نظام أو فئة أو صفحة. «مخفية» تبقى للبحث فقط ولا تُكتب في الواجهة أبداً.",
    pk: "term",
    title: "term",
    fields: [
      { key: "term", label: "الكلمة", kind: "text", required: true, lock: true, max: 80, hint: "كما يكتبها العميل. لا تتغير بعد الإضافة: احذفها وأضف غيرها" },
      {
        key: "target_kind",
        label: "نوع الوجهة",
        kind: "select",
        required: true,
        options: [
          { value: "system", label: "نظام" },
          { value: "category", label: "فئة" },
          { value: "link", label: "صفحة" },
        ],
      },
      { key: "target", label: "الوجهة", kind: "text", required: true, max: 200, ltr: true, hint: "مفتاح النظام أو الفئة، أو مسار صفحة يبدأ بـ /" },
      { key: "label", label: "العنوان", kind: "text", nullable: true, max: 80, hint: "يظهر للعميل بجانب الوجهة (للصفحات)" },
      { key: "hint", label: "التلميح", kind: "text", nullable: true, max: 160 },
      { key: "hidden", label: "مخفية", kind: "bool", hint: "الكلمة لا تُكتب في الواجهة ولا يردّدها الموقع، وتعمل في البحث فقط" },
      sort,
    ],
    columns: ["target_kind", "target", "hidden"],
    filters: ["target_kind", "hidden"],
    search: ["term", "target", "label"],
    canCreate: true,
    canDelete: true,
    order: ["sort", "term"],
  },
  {
    key: "out-of-scope",
    table: "out_of_scope_terms",
    group: "parts",
    label: "كلمات خارج النطاق",
    singular: "كلمة خارج النطاق",
    description: "بحثها يعطي رسالة «خارج النطاق». للبحث فقط ولا تُعرض.",
    pk: "term",
    title: "term",
    fields: [{ key: "term", label: "الكلمة", kind: "text", required: true, lock: true, max: 80 }, sort],
    columns: ["sort"],
    filters: [],
    search: ["term"],
    canCreate: true,
    canDelete: true,
    order: ["sort", "term"],
  },
  {
    key: "vehicles",
    table: "vehicles",
    group: "vehicles",
    label: "الموديلات",
    singular: "موديل",
    description: "الشركة والموديل ونوع الهيكل. الموديل المعطّل لا يظهر في منتقي السيارة.",
    pk: "slug",
    title: "model_ar",
    fields: [
      key({ key: "slug", label: "المعرّف" }),
      { key: "brand_ar", label: "الشركة (عربي)", kind: "text", required: true, max: 60 },
      { key: "model_ar", label: "الموديل (عربي)", kind: "text", required: true, max: 60 },
      { key: "brand_en", label: "الشركة (إنجليزي)", kind: "text", required: true, max: 60, ltr: true },
      { key: "model_en", label: "الموديل (إنجليزي)", kind: "text", required: true, max: 60, ltr: true },
      {
        key: "priority",
        label: "الأولوية",
        kind: "select",
        required: true,
        options: [
          { value: "A", label: "A" },
          { value: "B", label: "B" },
          { value: "C", label: "C" },
        ],
      },
      { key: "body", label: "نوع الهيكل", kind: "select", required: true, options: BODY_OPTIONS, hint: "من الهياكل العشرة، ويرسم مخطط السيارة" },
      { key: "enabled", label: "مفعّل", kind: "bool", hint: "الموديل المعطّل لا يظهر للعميل" },
      sort,
    ],
    columns: ["brand_ar", "body", "priority", "enabled"],
    filters: ["brand_ar", "body", "enabled", "priority"],
    search: ["brand_ar", "model_ar", "brand_en", "model_en", "slug"],
    status: "enabled",
    canCreate: true,
    canDelete: true,
    order: ["sort", "slug"],
  },
  {
    key: "generations",
    table: "vehicle_generations",
    group: "vehicles",
    label: "الأجيال",
    singular: "جيل",
    description: "رمز الجيل وسنواته ونوع هيكله والتحقق. «متحقق منه» يعني أن بياناته راجعها المركز.",
    pk: "id",
    title: "label",
    fields: [
      key({ key: "id", label: "المعرّف", hint: "مثل toyota-camry-xv70، ولا يتغير بعد الإضافة" }),
      { key: "vehicle_slug", label: "الموديل", kind: "select", required: true, source: "vehicles", lock: true },
      { key: "code", label: "رمز الجيل", kind: "text", nullable: true, max: 30, ltr: true, hint: "مثل XV70 أو J200" },
      { key: "label", label: "العنوان", kind: "text", required: true, max: 100, hint: "كما يظهر للعميل" },
      { key: "year_from", label: "من سنة", kind: "int", nullable: true, min: 1950, max: 2100 },
      { key: "year_to", label: "إلى سنة", kind: "int", nullable: true, min: 1950, max: 2100, hint: "فارغ = لسا يُنتج" },
      { key: "body", label: "نوع الهيكل", kind: "select", required: true, options: BODY_OPTIONS },
      { key: "verified", label: "متحقق منه", kind: "bool" },
      sort,
    ],
    columns: ["vehicle_slug", "code", "year_from", "year_to", "body", "verified"],
    filters: ["vehicle_slug", "body", "verified"],
    search: ["label", "code", "id", "vehicle_slug"],
    canCreate: true,
    canDelete: true,
    order: ["vehicle_slug", "sort", "id"],
  },
  {
    key: "vehicle-images",
    table: "vehicle_images",
    group: "vehicles",
    label: "صور الأجيال",
    singular: "صورة جيل",
    description: "صورة لكل جيل. النص البديل إلزامي لقارئ الشاشة.",
    pk: "generation_id",
    title: "generation_id",
    fields: [
      { key: "generation_id", label: "الجيل", kind: "select", required: true, source: "generations", lock: true },
      { ...url("image_url", "الصورة"), required: true, nullable: false },
      { key: "alt", label: "النص البديل", kind: "text", required: true, max: 200, hint: "يصف الصورة لمن لا يراها: «تويوتا كامري 2018 من الأمام»" },
      sort,
    ],
    columns: ["image_url", "alt"],
    filters: [],
    search: ["generation_id", "alt"],
    canCreate: true,
    canDelete: true,
    order: ["sort", "generation_id"],
  },
  {
    key: "key-sets",
    table: "key_sets",
    group: "keys",
    label: "أطقم المفاتيح",
    singular: "طقم مفاتيح",
    description: "الطقم مفتاحان مع البرمجة في المركز: مفتاح بصمة (ذكي) أو مفتاح عادي (بريموت). الأسعار من القائد في قسم الأسعار.",
    pk: "id",
    title: "name",
    fields: [
      key({ key: "id", label: "المعرّف" }),
      { key: "generation_id", label: "الجيل", kind: "select", required: true, source: "generations", lock: true },
      {
        key: "key_type",
        label: "النوع",
        kind: "select",
        required: true,
        options: [
          { value: "smart", label: "مفتاح بصمة" },
          { value: "remote", label: "مفتاح عادي" },
        ],
      },
      { key: "name", label: "الاسم", kind: "text", required: true, max: 120 },
      url("image_url", "الصورة"),
      published(),
      sort,
    ],
    columns: ["generation_id", "key_type", "published"],
    filters: ["key_type", "published"],
    search: ["name", "id", "generation_id"],
    status: "published",
    canCreate: true,
    canDelete: true,
    order: ["generation_id", "sort", "id"],
  },
  {
    key: "services",
    table: "services",
    group: "booking",
    label: "خدمات الحجز",
    singular: "خدمة",
    description: "بطاقات الخدمات في صفحة الحجز. الخدمة غير المنشورة لا تظهر للعميل.",
    pk: "slug",
    title: "name",
    fields: [
      key({ key: "slug", label: "المعرّف" }),
      { key: "name", label: "الاسم", kind: "text", required: true, max: 80 },
      { key: "hint", label: "التلميح", kind: "text", required: true, max: 160, hint: "سطر قصير تحت الاسم" },
      { key: "specialty", label: "التخصص", kind: "select", required: true, options: SPECIALTY },
      { key: "icon", label: "الأيقونة", kind: "select", required: true, options: SERVICE_ICONS },
      published(),
      sort,
    ],
    columns: ["specialty", "published", "sort"],
    filters: ["specialty", "published"],
    search: ["name", "slug", "hint"],
    status: "published",
    canCreate: true,
    canDelete: true,
    order: ["sort", "slug"],
  },
  {
    key: "symptoms",
    table: "symptoms",
    group: "booking",
    label: "الأعراض",
    singular: "عرض",
    description: "«وش تحس في سيارتك؟»: العرض والخدمة التي توجّه لها ودرجة الاستعجال.",
    pk: "id",
    title: "text",
    fields: [
      key({ key: "id", label: "المعرّف" }),
      { key: "text", label: "العرض", kind: "text", required: true, max: 160, hint: "كما يقوله العميل" },
      { key: "specialty", label: "التخصص", kind: "select", required: true, options: SPECIALTY },
      { key: "service_slug", label: "الخدمة", kind: "select", required: true, source: "services" },
      {
        key: "urgency",
        label: "الاستعجال",
        kind: "select",
        required: true,
        options: [
          { value: "normal", label: "عادي" },
          { value: "soon", label: "قريباً" },
          { value: "now", label: "الحين" },
        ],
      },
      { key: "note", label: "الملاحظة", kind: "textarea", required: true, max: 400, hint: "ما يقوله المركز للعميل عن هذا العرض" },
      sort,
    ],
    columns: ["specialty", "service_slug", "urgency"],
    filters: ["specialty", "urgency", "service_slug"],
    search: ["text", "note", "id"],
    canCreate: true,
    canDelete: true,
    order: ["sort", "id"],
  },
  {
    key: "dash-lights",
    table: "dash_lights",
    group: "booking",
    label: "لمبات الطبلون",
    singular: "لمبة",
    description: "اللمبة ولونها ومعناها وما يسوي العميل، وخدمة الحجز المقترحة.",
    pk: "id",
    title: "name",
    fields: [
      key({ key: "id", label: "المعرّف" }),
      { key: "name", label: "الاسم", kind: "text", required: true, max: 80 },
      {
        key: "color",
        label: "اللون",
        kind: "select",
        required: true,
        options: [
          { value: "red", label: "أحمر" },
          { value: "yellow", label: "كهرماني" },
        ],
      },
      { key: "meaning", label: "المعنى", kind: "textarea", required: true, max: 400 },
      { key: "action", label: "وش يسوي العميل", kind: "textarea", required: true, max: 400 },
      { key: "service_slug", label: "الخدمة المقترحة", kind: "select", nullable: true, source: "services" },
      sort,
    ],
    columns: ["color", "service_slug"],
    filters: ["color"],
    search: ["name", "meaning", "id"],
    canCreate: true,
    canDelete: true,
    order: ["sort", "id"],
  },
  {
    key: "zones",
    table: "diagram_zones",
    group: "booking",
    label: "نقاط المخطط",
    singular: "نقطة مخطط",
    description: "زر «احجز فحص لهذي المنطقة» تحت قطع كل نقطة في مخطط السيارة. بلا خدمة = بلا زر.",
    pk: "id",
    title: "name",
    fields: [
      { key: "id", label: "المعرّف", kind: "text", readonly: true, lock: true, ltr: true },
      { key: "n", label: "الرقم", kind: "int", readonly: true, lock: true },
      { key: "layer", label: "الطبقة", kind: "select", readonly: true, lock: true, source: "systems" },
      { key: "name", label: "الاسم", kind: "text", required: true, max: 80 },
      { key: "parts", label: "القطع", kind: "tags", readonly: true, lock: true, hint: "قطع النقطة من كتالوج القطع المنشور" },
      { key: "booking_service", label: "خدمة زر الحجز", kind: "select", nullable: true, source: "services", hint: "الخدمة التي يفتحها زر فحص المنطقة. فارغ = بلا زر" },
    ],
    columns: ["n", "layer", "booking_service"],
    filters: ["layer"],
    search: ["name", "id"],
    canCreate: false,
    canDelete: false,
    order: ["n"],
    note: "النقاط العشر ثابتة في رسم المخطط: تعدّل اسم النقطة وخدمة زر الحجز فقط.",
  },
  {
    key: "offers",
    table: "tasfiya_offers",
    group: "offers",
    label: "عروض التصفية",
    singular: "عرض تصفية",
    description: "تصفية كهرباء لموديل وسنوات محددة: قطع جديدة وشغل يد. الأسعار من القائد في قسم الأسعار.",
    pk: "slug",
    title: "title",
    fields: [
      key({ key: "slug", label: "المعرّف" }),
      { key: "title", label: "العنوان", kind: "text", required: true, max: 120 },
      { key: "vehicle_slug", label: "الموديل", kind: "select", required: true, source: "vehicles" },
      { key: "year_from", label: "من سنة", kind: "int", required: true, min: 1950, max: 2100 },
      { key: "year_to", label: "إلى سنة", kind: "int", required: true, min: 1950, max: 2100 },
      published(),
      sort,
    ],
    columns: ["vehicle_slug", "year_from", "year_to", "published"],
    filters: ["vehicle_slug", "published"],
    search: ["title", "slug"],
    status: "published",
    canCreate: true,
    canDelete: true,
    order: ["sort", "slug"],
  },
  {
    key: "offer-parts",
    table: "tasfiya_parts",
    group: "offers",
    label: "قطع التصفية",
    singular: "قطعة تصفية",
    description: "القطع الجديدة التي تدخل كل عرض تصفية، وفئة كل منها.",
    pk: "key",
    title: "name",
    fields: [
      key(),
      { key: "name", label: "الاسم", kind: "text", required: true, max: 80 },
      { key: "note", label: "الملاحظة", kind: "textarea", required: true, max: 300 },
      { key: "category_key", label: "الفئة", kind: "select", required: true, source: "categories" },
      sort,
    ],
    columns: ["category_key", "sort"],
    filters: ["category_key"],
    search: ["name", "key", "note"],
    canCreate: true,
    canDelete: true,
    order: ["sort", "key"],
  },
  {
    key: "offer-steps",
    table: "tasfiya_steps",
    group: "offers",
    label: "خطوات التصفية",
    singular: "خطوة",
    description: "خطوات شغل اليد بترتيبها.",
    pk: "n",
    title: "text",
    fields: [
      { key: "n", label: "رقم الخطوة", kind: "int", required: true, lock: true, min: 1, max: 99 },
      { key: "text", label: "الخطوة", kind: "textarea", required: true, max: 300 },
    ],
    columns: ["n"],
    filters: [],
    search: ["text"],
    canCreate: true,
    canDelete: true,
    order: ["n"],
  },
];

export function resourceByKey(key: string): ResourceDef | undefined {
  return CATALOG_RESOURCES.find((r) => r.key === key);
}

export function resourceByTable(table: string): ResourceDef | undefined {
  return CATALOG_RESOURCES.find((r) => r.table === table);
}

/** جداول الكتالوج التي تقبلها دالة الاسترجاع (مطابقة لما في القاعدة) */
export const CATALOG_TABLES: readonly string[] = CATALOG_RESOURCES.map((r) => r.table);

export function fieldOf(resource: ResourceDef, key: string): FieldDef | undefined {
  return resource.fields.find((f) => f.key === key);
}

/** الحقول القابلة للكتابة: ليست للقراءة فقط */
export function writableFields(resource: ResourceDef, mode: "create" | "update"): FieldDef[] {
  return resource.fields.filter((f) => !f.readonly && (mode === "create" || !f.lock));
}

/* ───────────── التحقق ───────────── */

export const CATALOG_MESSAGES = {
  invalid: "تعذّر الحفظ، حدّث الصفحة وجرّب مرة ثانية",
  unknown_resource: "هذا القسم غير موجود",
  borderline: "القطعة الحدّية ما تُنشر حتى يقرر المالك",
  link_target: "وجهة الصفحة لازم تبدأ بـ /",
  years: "سنة النهاية قبل سنة البداية",
  version: "النسخة غير صحيحة",
} as const;

export interface CatalogIssue {
  field: string | null;
  message: string;
}

function splitTags(value: string): string[] {
  return value
    .split(/[\n,،]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** نص مدخل حقل «مرادفات» (سطور أو فواصل) ← مصفوفة بلا تكرار */
export function parseTags(value: string): string[] {
  return [...new Set(splitTags(value))];
}

function fieldSchema(f: FieldDef): z.ZodType {
  const name = f.label;
  switch (f.kind) {
    case "bool":
      return z.boolean({ error: `${name}: اختر نعم أو لا` });
    case "int": {
      let n = z.number({ error: `${name}: اكتب رقماً صحيحاً` }).int({ error: `${name}: اكتب رقماً صحيحاً` });
      if (f.min !== undefined) n = n.min(f.min, { error: `${name}: لا يقل عن ${f.min}` });
      if (f.max !== undefined) n = n.max(f.max, { error: `${name}: لا يزيد على ${f.max}` });
      return f.nullable ? n.nullable() : n;
    }
    case "tags":
      return z
        .array(z.string().trim().min(1).max(60, { error: `${name}: المرادف الواحد حتى 60 حرفاً` }), { error: `${name}: غير صحيح` })
        .max(60, { error: `${name}: حتى 60 مرادفاً` })
        .transform((a) => [...new Set(a)]);
    case "select": {
      const allowed = f.options?.map((o) => o.value);
      let s: z.ZodType<string> = z.string({ error: `${name}: اختر من القائمة` });
      if (allowed) s = z.enum(allowed as [string, ...string[]], { error: `${name}: اختر من القائمة` });
      if (f.nullable) return z.preprocess((v) => (v === "" ? null : v), s.nullable());
      return z.preprocess((v) => (typeof v === "string" ? v.trim() : v), s.refine((v) => v.length > 0, { error: `${name}: اختر من القائمة` }));
    }
    default: {
      const max = f.max ?? 500;
      let s = z.string({ error: `${name}: اكتب النص` }).trim().max(max, { error: `${name}: حتى ${max} حرفاً` });
      if (f.required) s = s.min(1, { error: `${name}: مطلوب` });
      if (f.pattern) {
        const pattern = f.pattern;
        const message = f.patternMessage ?? `${name}: غير صحيح`;
        s = s.refine((v) => v === "" || pattern.test(v), { error: `${name}: ${message}` });
      }
      if (f.nullable) return z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), s.nullable());
      return s;
    }
  }
}

/** قيم الصف بعد التحقق: مفاتيح الحقول القابلة للكتابة فقط */
export type CatalogRowInput = Record<string, string | number | boolean | string[] | null>;

export function resourceSchema(resource: ResourceDef, mode: "create" | "update") {
  const shape: Record<string, z.ZodType> = {};
  for (const f of writableFields(resource, mode)) {
    const schema = fieldSchema(f);
    // الترتيب الغائب يبقى كما هو في التعديل ويصير 0 في الإضافة
    shape[f.key] = f.key === "sort" ? z.preprocess((v) => (v === "" || v === undefined ? 0 : v), schema) : schema;
  }
  return z.object(shape).superRefine((row, ctx) => {
    const r = row as Record<string, unknown>;
    if (resource.key === "types" && r.published === true && r.scope_note === "borderline") {
      ctx.addIssue({ code: "custom", path: ["published"], message: CATALOG_MESSAGES.borderline });
    }
    if (resource.key === "aliases" && r.target_kind === "link" && typeof r.target === "string" && !r.target.startsWith("/")) {
      ctx.addIssue({ code: "custom", path: ["target"], message: CATALOG_MESSAGES.link_target });
    }
    if ((resource.key === "generations" || resource.key === "offers") && typeof r.year_from === "number" && typeof r.year_to === "number" && r.year_to < r.year_from) {
      ctx.addIssue({ code: "custom", path: ["year_to"], message: CATALOG_MESSAGES.years });
    }
  });
}

export function firstCatalogIssue(error: z.ZodError): CatalogIssue {
  const issue = error.issues[0];
  return { field: issue && issue.path.length > 0 ? String(issue.path[0]) : null, message: issue?.message ?? CATALOG_MESSAGES.invalid };
}

/** مدخل نموذج الحفظ (إضافة أو تعديل) */
export const saveCatalogSchema = z.object({
  resource: z.string().min(1).max(40),
  mode: z.enum(["create", "update"]),
  /** المفتاح الأساسي للصف في التعديل */
  key: z.string().min(1).max(200).nullable(),
  values: z.record(z.string(), z.unknown()),
});

export const deleteCatalogSchema = z.object({
  resource: z.string().min(1).max(40),
  key: z.string().min(1).max(200),
});

export const restoreCatalogSchema = z.object({
  version: z.number({ error: CATALOG_MESSAGES.version }).int({ error: CATALOG_MESSAGES.version }).positive({ error: CATALOG_MESSAGES.version }),
});

/** تحويل قيمة حقل إلى نص النموذج وبالعكس (للواجهة) */
export function formValueOf(f: FieldDef, value: unknown): string | boolean {
  if (f.kind === "bool") return value === true;
  if (f.kind === "tags") return Array.isArray(value) ? value.join("\n") : "";
  if (value === null || value === undefined) return "";
  return String(value);
}

/** من نموذج نصي إلى قيم الحفظ قبل التحقق */
export function valuesFromForm(resource: ResourceDef, mode: "create" | "update", form: Record<string, string | boolean>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of writableFields(resource, mode)) {
    const raw = form[f.key];
    if (f.kind === "bool") out[f.key] = raw === true;
    else if (f.kind === "tags") out[f.key] = parseTags(typeof raw === "string" ? raw : "");
    else if (f.kind === "int") {
      const text = typeof raw === "string" ? toLatinDigits(raw).trim() : "";
      out[f.key] = text === "" ? (f.nullable ? null : f.key === "sort" ? 0 : Number.NaN) : Number(text);
    } else out[f.key] = typeof raw === "string" ? raw : "";
  }
  return out;
}

/** أرقام عربية وفارسية إلى لاتينية (الكتابة من لوحة مفاتيح عربية) */
export function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}
