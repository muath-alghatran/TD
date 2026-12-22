"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";

/**
 * زرا الطباعة (الملحق ب 5.5): A4 وإيصال 80 مم، بدل ملف PDF. الورقة صفحة مسمّاة في CSS الطباعة
 * (inv-a4 وinv-80)، فيختار الزر الصنف ثم يفتح نافذة الطباعة، ومنها «حفظ بتنسيق PDF» إن أراد.
 */
export function PrintButtons() {
  const [paper, setPaper] = useState<"a4" | "80">("a4");
  function print(next: "a4" | "80") {
    setPaper(next);
    const root = document.querySelector<HTMLElement>(".inv");
    root?.classList.remove("inv-a4", "inv-80");
    root?.classList.add(next === "a4" ? "inv-a4" : "inv-80");
    // الصفحة المسمّاة تُقرأ عند فتح الطباعة: إطار واحد بعد تغيير الصنف
    requestAnimationFrame(() => window.print());
  }
  return (
    <div className="inv-actions" data-paper={paper}>
      <button type="button" className="btn btn-primary btn-lg" onClick={() => print("a4")}>
        <Icon name="printer" size={20} />
        اطبع A4
      </button>
      <button type="button" className="btn btn-secondary btn-lg" onClick={() => print("80")}>
        <Icon name="receipt" size={20} />
        اطبع إيصال 80 مم
      </button>
    </div>
  );
}
