"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useHomeRequests } from "./useHomeRequests";
import { WireNode } from "./WireNode";

/** نص الشارة بجانب العنوان: «3 طلبات نشطة» بصيغ العدد العربية */
function activeBadge(n: number): string | null {
  if (n === 0) return null;
  if (n === 1) return "طلب نشط واحد";
  if (n === 2) return "طلبان نشطان";
  if (n <= 10) return `${n} طلبات نشطة`;
  return `${n} طلباً نشطاً`;
}

/**
 * بطاقة «طلباتي» (docs/brief-v1.2.md §4.9): مربع الأيقونة، والعنوان وبجانبه شارة عدد الطلبات
 * النشطة، والسطر الوصفي، وزر «عرض طلباتي» بعرض كامل. تظهر لمن عنده طلب فقط (برومت v3.0 §4.6.1):
 * الرئيسية ثابتة، فمكانها محجوز بالسمة data-orders على الصفحة قبل الرسم (orders-hint.ts)، وبدونها
 * تبقى مخفية بـCSS فلا تقفز الصفحة بعد الترطيب.
 */
export function OrdersStrip() {
  const home = useHomeRequests();
  const badge = home ? activeBadge(home.activeCount) : null;
  const note = badge ? null : home ? "ما عندك طلب نشط الحين" : null;

  return (
    <section className="card orders-strip" aria-labelledby="orders-strip-title">
      <WireNode kind="ring" />
      <div className="orders-strip-row">
        <span className="tile-ic">
          <Icon name="route" size={22} strokeWidth={1.75} />
        </span>
        <div className="orders-strip-text">
          <div className="orders-strip-hd">
            <h2 id="orders-strip-title" className="orders-strip-title">
              طلباتي
            </h2>{" "}
            {/* منطقة حية موجودة من الأول: الشارة تظهر بعد قراءة المخزن فتُعلَن */}
            <span aria-live="polite">{badge && <span className="tag tag-accent">{badge}</span>}</span>
          </div>
          <p className="orders-strip-say">كل طلباتك بوعودها المحسوبة في مكان واحد</p>
          {note && <p className="orders-strip-note">{note}</p>}
        </div>
      </div>
      <Link href="/orders" className="btn btn-secondary btn-block orders-strip-btn">
        عرض طلباتي
        <Icon name="chevronLeft" size={18} strokeWidth={2} />
      </Link>
    </section>
  );
}
