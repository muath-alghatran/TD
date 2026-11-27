"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useDemoUser, useMyRequests } from "@/lib/demo/hooks";
import { isActive } from "@/lib/demo/stages";
import { toArabicDigits } from "@/lib/format";

function activeWord(n: number): string {
  if (n === 0) return "ما عندك طلب نشط الحين";
  if (n === 1) return "عندك طلب نشط واحد";
  if (n === 2) return "عندك طلبان نشطان";
  if (n <= 10) return `عندك ${toArabicDigits(n)} طلبات نشطة`;
  return `عندك ${toArabicDigits(n)} طلباً نشطاً`;
}

/** شريط «طلباتي» بعرض الصفحة: الوعد، وعدد الطلبات النشطة من المخزن، وزر «عرض طلباتي» */
export function OrdersStrip() {
  const user = useDemoUser();
  const requests = useMyRequests();
  const count = requests.filter(isActive).length;

  return (
    <section className="orders-strip" aria-labelledby="orders-strip-title">
      <div className="page orders-strip-in">
        <span className="box-ic">
          <Icon name="route" size={22} />
        </span>
        <div className="orders-strip-text">
          <h2 id="orders-strip-title" className="orders-strip-title">
            طلباتي
          </h2>
          <p className="orders-strip-say">كل طلباتك بوعودها المحسوبة في مكان واحد</p>
          {/* قبل معرفة الدخول (الخادم والترطيب) يُحجز السطر فلا يُزاح ما تحته */}
          <p className="orders-strip-count" aria-live="polite">
            {user ? activeWord(count) : "سجّل دخولك برقم جوالك وتشوف طلباتك هنا"}
          </p>
        </div>
        <Link href="/orders" className="btn btn-secondary orders-strip-btn">
          عرض طلباتي
          <Icon name="chevronLeft" size={16} />
        </Link>
      </div>
    </section>
  );
}
