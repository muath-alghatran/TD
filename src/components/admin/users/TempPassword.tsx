"use client";

import { useState } from "react";
import { AdminIcon } from "@/components/admin/kit/AdminIcon";

/**
 * كلمة المرور المؤقتة (برومت v3.0 §5.9 والقرار 315): تظهر للقائد هنا مرة واحدة فقط، ولا تُخزَّن ولا تُسجَّل
 * في أي مكان. «تم» يمسحها من الذاكرة. يسلّمها القائد للمشرف بنفسه، وأول دخول يطلب تغييرها.
 */
export function TempPassword({ username, password, onDone, heading = "كلمة المرور المؤقتة" }: { username: string; password: string; onDone: () => void; heading?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="adm-temp-pass card" aria-labelledby="adm-temp-pass-title" role="alert">
      <h3 id="adm-temp-pass-title" className="adm-ppl-h3">
        {heading}
      </h3>
      <p className="adm-ppl-sub">
        اسم المستخدم: <b className="t-data" dir="ltr">{username}</b>
      </p>
      <p className="adm-temp-pass-value">
        <bdi className="t-data" dir="ltr" data-testid="temp-password">
          {password}
        </bdi>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(password);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          <AdminIcon name="copy" size={16} />
          {copied ? "اننسخت" : "انسخ الكلمة"}
        </button>
      </p>
      <p className="adm-ppl-sub">
        تظهر هذي المرة فقط ولا تنحفظ في أي مكان. سلّمها للمشرف بنفسك، وأول دخول يطلب منه يغيّرها. لو ضاعت اعمل «كلمة مرور جديدة».
      </p>
      <button type="button" className="btn btn-primary" onClick={onDone}>
        سلّمتها، أخفِها
      </button>
    </section>
  );
}
