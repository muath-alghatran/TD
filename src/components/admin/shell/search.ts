/**
 * البحث الشامل في اللوحة (برومت v3.0 §5.1): رمز الطلب TD-، والجوال، ورقم التتبع، والقطعة. يُفتح
 * بـ «/» أو Ctrl+K من أي صفحة (CommandPalette). هنا العقد ومزوّد الأقسام الأولي، وكلها دوال صافية.
 *
 * عقد المزوّد لوكيل الطلبات:
 *   - مصدر بحث AdminSearchSource: معرّف، وعنوان مجموعة النتائج، ودالة search(query) ترجع نتائج.
 *   - search تكون Server Action (ملف 'use server' يتحقق من requireStaff بنفسه، لأن الدالة نقطة نهاية
 *     عامة)، وتُمرَّر من src/app/admin/(panel)/layout.tsx إلى AdminShell في searchSources. أو دالة
 *     عميل إن رُكّب AdminShell من مكوّن عميل.
 *   - الاستعلام يصل مصنفاً (intent) فلا يعيد كل مزوّد تحليله، ورمز الطلب والجوال بصيغتهما الموحدة.
 *   - href في النتيجة مسار داخل اللوحة («/orders/<id>»)، ولوحة البحث تضيف البادئة حسب السطح.
 *   - الجوال في النتيجة مخفي جزئياً (maskPhone) ما لم يكن للموظف view_full_phone (§5.7).
 */
import { normalizePhone, isSaudiMobile } from "@/lib/domain/address";
import { normalizeRequestCode } from "@/lib/domain/codes";
import { searchableArabic, stripDefiniteArticle } from "@/lib/arabic-text";
import type { AdminIconName } from "../kit/AdminIcon";

/** ما فهمناه من نص البحث، ليختار كل مزوّد جداوله */
export type SearchIntent =
  /** «TD-00042» أو «td 42» بأرقام عربية أو لاتينية، بصيغته الموحدة */
  | { kind: "order_code"; code: string }
  /** جوال سعودي كامل بصيغة 05xxxxxxxx */
  | { kind: "phone"; phone: string }
  /** أرقام فقط وليست جوالاً كاملاً: رقم طلب بلا TD، أو آخر أرقام الجوال، أو رقم تتبع رقمي */
  | { kind: "digits"; digits: string }
  /** كلمة واحدة لاتينية فيها أرقام (6 أحرف فأكثر): رقم تتبع أو رقم قطعة */
  | { kind: "code"; code: string }
  /** كلمات: اسم قطعة أو عميل */
  | { kind: "text"; text: string };

export type SearchIntentKind = SearchIntent["kind"];

export interface AdminSearchQuery {
  /** النص كما كُتب بعد حذف المسافات من طرفيه */
  text: string;
  /** للمقارنة: searchableArabic (أرقام لاتينية، وألف وياء وتاء مربوطة موحدة، بلا رموز) */
  normalized: string;
  intent: SearchIntent;
}

export interface AdminSearchResult {
  /** فريد داخل المصدر */
  id: string;
  title: string;
  subtitle?: string | null;
  /** شارة قصيرة بجانب العنوان: المرحلة أو النوع */
  badge?: string | null;
  /** مسار داخل اللوحة: «/orders/<id>» */
  href: string;
  icon?: AdminIconName;
}

export interface AdminSearchSource {
  /** ثابت: «orders»، «customers»، «shipments»، «parts» */
  id: string;
  /** عنوان مجموعة النتائج في لوحة البحث */
  label: string;
  /** أقل عدد أحرف قبل النداء (الافتراضي 2) */
  minLength?: number;
  /** أنواع الاستعلام التي يخدمها المصدر (بدونها كلها) */
  intents?: readonly SearchIntentKind[];
  /** حتى 8 نتائج مرتبة بالأقرب. الخطأ يظهر سطراً في مجموعته ولا يوقف بقية المصادر */
  search: (query: AdminSearchQuery) => Promise<AdminSearchResult[]>;
}

function latinDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function classifyQuery(input: string): SearchIntent {
  const text = latinDigits(input).trim();
  if (!text) return { kind: "text", text: "" };

  const code = normalizeRequestCode(text);
  if (code) return { kind: "order_code", code };

  const compact = text.replace(/[\s()-]/g, "");
  if (/^\+?\d+$/.test(compact)) {
    const phone = normalizePhone(compact);
    if (isSaudiMobile(phone)) return { kind: "phone", phone };
    return { kind: "digits", digits: compact.replace(/^\+/, "") };
  }

  if (!/\s/.test(text) && text.length >= 6 && /\d/.test(text) && /^[A-Za-z0-9][A-Za-z0-9-]*$/.test(text)) {
    return { kind: "code", code: text.toUpperCase() };
  }

  return { kind: "text", text: searchableArabic(text) };
}

export function buildSearchQuery(input: string): AdminSearchQuery {
  const text = input.trim();
  return { text, normalized: searchableArabic(text), intent: classifyQuery(text) };
}

/** هل يُنادى المصدر لهذا الاستعلام؟ */
export function sourceAccepts(source: Pick<AdminSearchSource, "minLength" | "intents">, query: AdminSearchQuery): boolean {
  if (query.text.length < (source.minLength ?? 2)) return false;
  return !source.intents || source.intents.includes(query.intent.kind);
}

/** ما يكفي من القسم لنتيجة البحث (AdminSection يطابقه) */
export interface SearchableSection {
  key: string;
  label: string;
  path: string;
  icon: AdminIconName;
  summary: string;
  keywords: readonly string[];
}

/**
 * المزوّد الأولي: ينتقل بين الأقسام الظاهرة للموظف. بلا نص كل الأقسام بترتيبها، ومع النص الأقسام التي
 * فيها كل كلماته (بلا «ال» التعريف)، والاسم قبل الكلمات الإضافية قبل الوصف.
 */
export function searchSections(query: Pick<AdminSearchQuery, "normalized">, sections: readonly SearchableSection[]): AdminSearchResult[] {
  const words = query.normalized.split(" ").filter(Boolean).map(stripDefiniteArticle);
  const scored = sections
    .map((section, index) => {
      if (words.length === 0) return { section, index, score: 1 };
      const label = searchableArabic(section.label);
      const keywords = section.keywords.map(searchableArabic).join(" ");
      const summary = searchableArabic(section.summary);
      let score = 0;
      for (const word of words) {
        const hit = label.startsWith(word) || label.startsWith(`ال${word}`) ? 4 : label.includes(word) ? 3 : keywords.includes(word) ? 2 : summary.includes(word) ? 1 : 0;
        if (hit === 0) return { section, index, score: 0 };
        score += hit;
      }
      return { section, index, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map(({ section }) => ({
    id: `section:${section.key}`,
    title: section.label,
    subtitle: section.summary,
    href: section.path,
    icon: section.icon,
  }));
}

/** وصف نوع الاستعلام للموظف تحت خانة البحث */
export function intentHint(intent: SearchIntent): string | null {
  switch (intent.kind) {
    case "order_code":
      return `رمز طلب: ${intent.code}`;
    case "phone":
      return `رقم جوال: ${intent.phone}`;
    case "digits":
      return "أرقام: رقم طلب أو آخر أرقام الجوال أو رقم تتبع";
    case "code":
      return "رقم تتبع أو رقم قطعة";
    case "text":
      return null;
  }
}
