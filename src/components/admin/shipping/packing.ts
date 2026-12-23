/**
 * إرشاد التغليف حسب نوع القطعة (الملحق أ 10.14 والملحق ب 10.14): يظهر في صفحة «أنشئ الشحنة» بجانب كل
 * بند بحسب مفتاح نوعه، وبعده الإرشاد العام للكرتون الخارجي. دوال صافية بلا قاعدة بيانات.
 */

interface PackingRule {
  /** مفتاح نوع القطعة (part_types.key) يطابق النمط */
  match: RegExp;
  text: string;
}

const RULES: readonly PackingRule[] = [
  {
    match: /(headlamp|head_lamp|headlight|tail_?lamp|lamp|light)/,
    text: "الشمعة في كرتونها الأصلي داخل كرتون مزدوج، مع حماية مواضع التثبيت وتصويرها.",
  },
  { match: /(alternator|starter)/, text: "غطِّ الأطراف والبكرة، وثبّتها بحشو يمنع الحركة." },
  { match: /(compressor)/, text: "غطِّ الفتحات وضعه واقفاً. بلا غاز، والكمبروسر المقفل الفتحات بزيته بموافقة الناقل الكتابية." },
  {
    match: /(ac_condenser|ac_evaporator|radiator$|^radiator|evaporator|condenser)/,
    text: "لوح مقوى على الزعانف وحماية للمواسير، وكرتون بحجمه بلا فراغات.",
  },
  { match: /(fan|blower|coolant_tank|washer_tank)/, text: "احمِ الريش وسدّ الفتحات، وثبّت القطعة بحشو يمنع حركتها." },
  {
    match: /(control_arm|arm|shock|strut|bush|bushing|stabilizer|link|tie_rod|ball_joint|rack|suspension)/,
    text: "احمِ الأغطية المطاطية والبراغي، ولفّ القطعة قبل وضعها في الكرتون.",
  },
  { match: /(hub|bearing|wheel_hub|drum|shaker|shackle)/, text: "كرتون مستقل بحشو يمنع حركتها، فالقطعة ثقيلة." },
  { match: /(sensor|maf|map|ecu|module|relay|fuse|coil)/, text: "الحساسات والوحدات في كيس مضاد للكهرباء الساكنة، ثم كرتونها." },
  { match: /(spark|plug|bulb)/, text: "تبقى في علبها الأصلية داخل الكرتون." },
];

export const GENERAL_PACKING: readonly string[] = [
  "البوليصة على الكرتون الخارجي، وأزل الملصقات القديمة.",
  "نسخة من العنوان ورقم الطلب داخل الكرتون.",
  "صوّر القطعة، ثم القطعة داخل الكرتون بحشوها، ثم الكرتون مغلقاً.",
];

/** إرشاد نوع واحد، أو null إن ما له إرشاد خاص */
export function packingGuidanceFor(partKey: string | null | undefined): string | null {
  if (!partKey) return null;
  const key = partKey.toLowerCase();
  return RULES.find((r) => r.match.test(key))?.text ?? null;
}

/** إرشادات بنود الشحنة بلا تكرار، مع اسم البند */
export function packingForItems(items: readonly { label: string; part_key: string | null }[]): { label: string; text: string }[] {
  const seen = new Set<string>();
  const out: { label: string; text: string }[] = [];
  for (const item of items) {
    const text = packingGuidanceFor(item.part_key);
    if (!text) continue;
    const id = `${item.label}|${text}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ label: item.label, text });
  }
  return out;
}
