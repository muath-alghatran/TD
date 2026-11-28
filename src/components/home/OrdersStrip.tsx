"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useDemoUser, useMyRequests } from "@/lib/demo/hooks";
import { isActive } from "@/lib/demo/stages";
import { toArabicDigits } from "@/lib/format";
import { WireNode } from "./WireNode";

/** نص الشارة بجانب العنوان: «٣ طلبات نشطة» بصيغ العدد العربية */
function activeBadge(n: number): string | null {
  if (n === 0) return null;
  if (n === 1) return "طلب نشط واحد";
  if (n === 2) return "طلبان نشطان";
  if (n <= 10) return `${toArabicDigits(n)} طلبات نشطة`;
  return `${toArabicDigits(n)} طلباً نشطاً`;
}

/**
 * بطاقة «طلباتي» (docs/brief-v1.2.md §4.9): مربع الأيقونة، والعنوان وبجانبه شارة عدد الطلبات
 * النشطة من المخزن، والسطر الوصفي، وزر «عرض طلباتي» بعرض كامل.
 */
export function OrdersStrip() {
  const user = useDemoUser();
  const requests = useMyRequests();
  const count = requests.filter(isActive).length;
  const badge = user ? activeBadge(count) : null;
  // بلا شارة يبقى سطر الحالة: دعوة الدخول للزائر (وهي ما يرسمه الخادم)، أو «ما عندك طلب نشط»
  const note = badge ? null : user ? "ما عندك طلب نشط الحين" : "سجّل دخولك برقم جوالك وتشوف طلباتك هنا";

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
