import { Icon } from "@/components/ui/Icon";
import type { PartSystemIcon, PartSystemKey } from "@/lib/data/parts";
import { partIcon } from "@/lib/part-icons";

/** أيقونة كل نظام — نفسها في بلاطات الأنظمة، وتظهر مكان شكل القطعة التي لا شكل لها */
export const SYSTEM_ICON: Readonly<Record<PartSystemKey, PartSystemIcon>> = {
  electrical: "zap",
  ac: "snowflake",
  chassis: "spring",
  mechanics: "cog",
};

/**
 * شكل القطعة: رسم خطي 64×64 من src/lib/part-icons.ts بلون النص الحالي، أو أيقونة نظامها حين لا
 * شكل لها. زخرفي: الاسم مكتوب بجانبه دائماً.
 */
export function PartShape({ glyph, system, size = 40 }: { glyph: string | null; system: PartSystemKey | null; size?: number }) {
  const inner = partIcon(glyph);
  if (!inner) return <Icon name={system ? SYSTEM_ICON[system] : "cog"} size={Math.round(size * 0.55)} strokeWidth={1.75} />;
  return (
    <svg
      className="part-shape"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      // نص ثابت من ملف الأشكال في المستودع، لا مدخلات مستخدم
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  );
}
