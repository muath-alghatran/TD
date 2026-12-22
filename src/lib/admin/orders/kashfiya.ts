/**
 * نموذج الكشفية عند التسليم (برومت v3.0 §5.3 والقرار 12): جزآها حسب خدمات الطلب (`kashfiyaParts`):
 * قراءات الكهرباء قبل وبعد، وزوايا الميزان (كامبر وكاستر وتو لكل عجلة) قبل وبعد مع المدى المسموح، وصورتا
 * قبل وبعد. تُحفظ في requests.kashfiya (KashfiyaJson) ثم تقرؤها دالة إصدار الوثيقة. دوال صافية: تحويل
 * النموذج النصي إلى JSON بتحقق، وبالعكس لإعادة فتح ما حُفظ.
 *
 * الأرقام لاتينية (تُقبل الأرقام العربية في الإدخال وتُحوَّل). الحقل الفارغ لا يُحفظ، والزاوية بلا قراءة
 * «قبل» و«بعد» معاً تُهمل، والمدى المقلوب (الأدنى فوق الأعلى) خطأ بسطره.
 */
import {
  ALIGNMENT_ANGLE_NAMES,
  WHEEL_NAMES,
  type AlignmentAngle,
  type WheelAlignment,
  type WheelPosition,
} from "@/lib/certificate-schema";
import type { KashfiyaJson } from "@/lib/db/types";

/** قراءة كهرباء: نصوص كما تُكتب («12.6 V») */
export interface ElectricalRow {
  label: string;
  before: string;
  after: string;
}

export const WHEELS: readonly WheelPosition[] = [
  "front-left",
  "front-right",
  "rear-left",
  "rear-right",
];
export type AngleKey = "camber" | "caster" | "toe";

/** زاوية بحقولها النصية */
export interface AngleFields {
  before: string;
  after: string;
  min: string;
  max: string;
}

export type WheelFields = Record<AngleKey, AngleFields>;

export interface KashfiyaForm {
  electrical: ElectricalRow[];
  alignment: Record<WheelPosition, WheelFields>;
  /** معرّفا صورتي قبل وبعد (media.id) أو null */
  photos: { before: string | null; after: string | null };
}

export const EMPTY_ANGLE: AngleFields = {
  before: "",
  after: "",
  min: "",
  max: "",
};

/** الكاستر للعجلتين الأماميتين فقط */
export function anglesOf(wheel: WheelPosition): readonly AngleKey[] {
  return wheel.startsWith("front")
    ? ["camber", "caster", "toe"]
    : ["camber", "toe"];
}

/** أسماء قراءات الكهرباء المعتادة (عناوين فقط، بلا قيم) */
export const DEFAULT_ELECTRICAL_LABELS: readonly string[] = [
  "صحة البطارية",
  "جهد الشحن والمكينة شغالة",
  "فحص السلف (جهد التشغيل)",
  "الحساسات",
  "الأعطال المقروءة",
  "الأعطال الممسوحة",
];

export function emptyKashfiyaForm(): KashfiyaForm {
  const alignment = Object.fromEntries(
    WHEELS.map((w) => [
      w,
      {
        camber: { ...EMPTY_ANGLE },
        caster: { ...EMPTY_ANGLE },
        toe: { ...EMPTY_ANGLE },
      },
    ]),
  ) as Record<WheelPosition, WheelFields>;
  return {
    electrical: DEFAULT_ELECTRICAL_LABELS.map((label) => ({
      label,
      before: "",
      after: "",
    })),
    alignment,
    photos: { before: null, after: null },
  };
}

/** «١٢٫٦» ← «12.6» */
export function latinDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",")
    .trim();
}

/** رقم من نص، أو null للفارغ، أو undefined لما ليس رقماً */
export function parseAngle(value: string): number | null | undefined {
  const t = latinDigits(value).replace(/°/g, "").replace(/\s+/g, "");
  if (t === "") return null;
  if (!/^[-+−]?\d+(\.\d+)?$/.test(t)) return undefined;
  return Number(t.replace("−", "-"));
}

export interface KashfiyaIssue {
  /** مفتاح الحقل: «alignment.front-left.camber» أو «electrical.2» */
  path: string;
  message: string;
}

export interface BuiltKashfiya {
  kashfiya: KashfiyaJson;
  issues: KashfiyaIssue[];
}

const PHOTO_PREFIX = "media:";

/** النموذج ← requests.kashfiya، بحسب الجزأين المطلوبين في الطلب */
export function buildKashfiya(
  form: KashfiyaForm,
  parts: { electrical: boolean; alignment: boolean },
): BuiltKashfiya {
  const issues: KashfiyaIssue[] = [];
  const out: KashfiyaJson = {};

  if (parts.electrical) {
    out.electrical_readings = form.electrical
      .map((r) => ({
        label: r.label.trim(),
        before: r.before.trim(),
        after: r.after.trim(),
      }))
      .filter((r) => r.label !== "" && (r.before !== "" || r.after !== ""));
  }

  if (parts.alignment) {
    const wheels: WheelAlignment[] = [];
    for (const wheel of WHEELS) {
      const built: Partial<Record<AngleKey, AlignmentAngle>> = {};
      for (const key of anglesOf(wheel)) {
        const f = form.alignment[wheel][key];
        const path = `alignment.${wheel}.${key}`;
        const nums = {
          before: parseAngle(f.before),
          after: parseAngle(f.after),
          min: parseAngle(f.min),
          max: parseAngle(f.max),
        };
        if (
          nums.before === null &&
          nums.after === null &&
          nums.min === null &&
          nums.max === null
        )
          continue;
        const { before, after, min, max } = nums;
        if (
          before === undefined ||
          after === undefined ||
          min === undefined ||
          max === undefined
        ) {
          issues.push({
            path,
            message: `${WHEEL_NAMES[wheel]} — ${ALIGNMENT_ANGLE_NAMES[key]}: اكتب أرقاماً فقط.`,
          });
          continue;
        }
        if (before === null || after === null || min === null || max === null) {
          issues.push({
            path,
            message: `${WHEEL_NAMES[wheel]} — ${ALIGNMENT_ANGLE_NAMES[key]}: كمّل قبل وبعد والمدى المسموح، أو فضّي الأربعة.`,
          });
          continue;
        }
        if (min > max) {
          issues.push({
            path,
            message: `${WHEEL_NAMES[wheel]} — ${ALIGNMENT_ANGLE_NAMES[key]}: الحد الأدنى فوق الأعلى.`,
          });
          continue;
        }
        built[key] = { before, after, min, max };
      }
      if (built.camber && built.toe) {
        wheels.push({
          wheel,
          camber: built.camber,
          caster: wheel.startsWith("front") ? (built.caster ?? null) : null,
          toe: built.toe,
        });
      } else if (built.camber || built.toe || built.caster) {
        issues.push({
          path: `alignment.${wheel}`,
          message: `${WHEEL_NAMES[wheel]}: الكامبر والتو معاً مطلوبان لهذه العجلة.`,
        });
      }
    }
    out.alignment_readings =
      wheels as unknown as KashfiyaJson["alignment_readings"];
  }

  out.photos = [
    {
      key: "before",
      label: "قبل",
      image_url: form.photos.before
        ? `${PHOTO_PREFIX}${form.photos.before}`
        : null,
    },
    {
      key: "after",
      label: "بعد",
      image_url: form.photos.after
        ? `${PHOTO_PREFIX}${form.photos.after}`
        : null,
    },
  ];
  return { kashfiya: out, issues };
}

function angleFields(angle: AlignmentAngle | null | undefined): AngleFields {
  if (!angle) return { ...EMPTY_ANGLE };
  return {
    before: String(angle.before),
    after: String(angle.after),
    min: String(angle.min),
    max: String(angle.max),
  };
}

/** ما حُفظ ← نموذج (لإعادة الفتح) */
export function kashfiyaToForm(
  saved: KashfiyaJson | null | undefined,
): KashfiyaForm {
  const form = emptyKashfiyaForm();
  if (!saved) return form;
  if (
    Array.isArray(saved.electrical_readings) &&
    saved.electrical_readings.length > 0
  ) {
    const byLabel = new Map(saved.electrical_readings.map((r) => [r.label, r]));
    const known = form.electrical.map((row) => {
      const hit = byLabel.get(row.label);
      byLabel.delete(row.label);
      return hit
        ? { label: hit.label, before: hit.before, after: hit.after }
        : row;
    });
    form.electrical = [
      ...known,
      ...[...byLabel.values()].map((r) => ({
        label: r.label,
        before: r.before,
        after: r.after,
      })),
    ];
  }
  for (const w of (saved.alignment_readings ??
    []) as unknown as WheelAlignment[]) {
    if (!w || !WHEELS.includes(w.wheel)) continue;
    form.alignment[w.wheel] = {
      camber: angleFields(w.camber),
      caster: angleFields(w.caster),
      toe: angleFields(w.toe),
    };
  }
  for (const p of saved.photos ?? []) {
    if (p.image_url?.startsWith(PHOTO_PREFIX))
      form.photos[p.key] = p.image_url.slice(PHOTO_PREFIX.length);
  }
  return form;
}

/** هل يمكن تسليم الطلب بلا كشفية؟ «أخرى» وحدها والسطحة بلا كشفية */
export function needsKashfiya(parts: {
  electrical: boolean;
  alignment: boolean;
}): boolean {
  return parts.electrical || parts.alignment;
}

/** «القراءة خارج المدى» لعلامة النموذج */
export function outOfRange(f: AngleFields, which: "before" | "after"): boolean {
  const v = parseAngle(f[which]);
  const lo = parseAngle(f.min);
  const hi = parseAngle(f.max);
  if (typeof v !== "number" || typeof lo !== "number" || typeof hi !== "number")
    return false;
  return v < lo || v > hi;
}
