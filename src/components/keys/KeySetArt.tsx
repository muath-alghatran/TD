import type { KeySetType } from "@/lib/data/keys";
import "./keys.css";

/** مفتاح بصمة: جسم بيضاوي، وفتحة الحلقة، وثلاثة أزرار */
function SmartKey() {
  return (
    <>
      <rect className="o t" x="0" y="0" width="48" height="84" rx="16" />
      <rect className="o" x="17" y="7" width="14" height="6" rx="3" />
      <rect className="d" x="13" y="24" width="22" height="12" rx="6" />
      <rect className="d" x="13" y="42" width="22" height="12" rx="6" />
      <rect className="d" x="13" y="60" width="22" height="12" rx="6" />
    </>
  );
}

/** مفتاح عادي: رأس بريموت بزرّين، وسنّ المفتاح تحته */
function RemoteKey() {
  return (
    <>
      <rect className="o t" x="0" y="0" width="40" height="58" rx="10" />
      <rect className="o" x="13" y="6" width="14" height="6" rx="3" />
      <rect className="d" x="10" y="20" width="20" height="10" rx="5" />
      <rect className="d" x="10" y="36" width="20" height="10" rx="5" />
      <path className="o" d="M14 58 V96 L20 102 L26 96 V88 L23 85 L26 82 V76 L23 73 L26 70 V58" />
    </>
  );
}

/**
 * رسم توضيحي لطقم المفاتيح حسب نوعه: مفتاحان جنب بعض، بخط الرسم ولون النص الحالي وبلا شعارات.
 * يظهر مكان صورة الطقم ما دام image_url فارغاً، وتحته «صورة توضيحية» (أسفل الإطار متروك لها).
 * زخرفي: اسم الطقم بجانبه.
 */
export function KeySetArt({ type }: { type: KeySetType }) {
  return (
    <svg className="kset-art" viewBox="0 0 200 150" aria-hidden="true" focusable="false">
      {type === "smart" ? (
        <>
          <g transform="translate(38 18) rotate(-12 24 42)">
            <SmartKey />
          </g>
          <g transform="translate(114 18) rotate(9 24 42)">
            <SmartKey />
          </g>
        </>
      ) : (
        <>
          <g transform="translate(44 9) rotate(-14 20 51)">
            <RemoteKey />
          </g>
          <g transform="translate(116 9) rotate(10 20 51)">
            <RemoteKey />
          </g>
        </>
      )}
    </svg>
  );
}
