"use client";

import Link from "next/link";
import { useEffect, useMemo, type CSSProperties } from "react";
import { ActionBar } from "@/components/shell/ActionBar";
import { Icon } from "@/components/ui/Icon";
import { piecesWord } from "@/lib/db/orders/cart";
import { buildOrderPreview, LINE_STATE_TEXT, type OrderLine } from "@/lib/db/orders/preview";
import { CartIcon } from "./CartIcon";
import { refreshCart, removeLine, setLineQuantity, useCart, type CartState } from "./cart-store";
import { Money } from "./Money";
import { Quantity } from "./Quantity";
import { useOrderTables } from "./useOrderTables";

function LineCard({ line, onChange, onRemove }: { line: OrderLine; onChange: (quantity: number) => void; onRemove: () => void }) {
  const bad = line.state !== "ok";
  return (
    <li className={`card cart-line${bad ? " is-bad" : ""}`}>
      <div className="cart-line-top">
        <div className="cart-line-text">
          <h2 className="cart-line-name">{line.name}</h2>
          <p className="cart-line-meta">
            {line.grade_name && <span>{line.grade_name}</span>}
            {line.vehicle?.label && <span>{line.vehicle.label}</span>}
          </p>
        </div>
        <button type="button" className="icon-btn cart-remove" aria-label={`احذف ${line.name} من السلة`} onClick={onRemove}>
          <Icon name="trash" size={20} />
        </button>
      </div>
      {bad && line.state !== "ok" ? (
        <p className="form-error" role="alert">
          {LINE_STATE_TEXT[line.state]}
        </p>
      ) : (
        <div className="cart-line-bottom">
          <Quantity value={line.quantity} onChange={onChange} label={`كمية ${line.name}`} />
          <p className="cart-line-price">
            <span className="cart-line-unit">
              {line.unit_price !== null && line.quantity > 1 ? (
                <>
                  <Money halalas={line.unit_price} /> للقطعة
                </>
              ) : null}
            </span>
            <Money halalas={line.line_total} className="cart-line-total" />
          </p>
        </div>
      )}
    </li>
  );
}

/** السلة قبل الترطيب: مكانها محجوز بارتفاع بطاقة */
/** هيكل بطول السلة النهائي (بطاقة لكل بند ثم الملخص): الأسعار تصل من الخادم بعد الرسم فلا يقفز ما تحتها */
function CartSkeleton({ lines = 2 }: { lines?: number }) {
  return <div className="card cart-skeleton" style={{ "--lines": Math.min(Math.max(lines, 1), 12) } as CSSProperties} aria-hidden="true" />;
}

function Empty() {
  return (
    <section className="card cart-empty" aria-labelledby="cart-empty-title">
      <span className="tile-ic">
        <CartIcon size={24} />
      </span>
      <h2 id="cart-empty-title" className="cart-empty-title">
        سلتك فاضية
      </h2>
      <p className="hint">اختر القطعة اللي تحتاجها وأضفها للسلة، وبعدها تتمم الطلب مرة وحدة.</p>
      <Link href="/parts" className="btn btn-primary btn-lg">
        تصفح قطع الغيار
      </Link>
    </section>
  );
}

/**
 * السلة (برومت v3.0 §4.3): بنودها بأسعارها حسب سيارة كل بند، وتعديل الكمية والحذف والمجموع. البند بلا
 * سعر «بعد التأكيد». رسوم الشحن والمدينة في إتمام الطلب. السلة على الجهاز، وللعميل الداخل تُقرأ من حسابه.
 */
export function CartScreen() {
  const cart: CartState = useCart();
  useEffect(() => {
    void refreshCart();
  }, []);
  const table = useOrderTables(cart.items, cart.ready);
  const preview = useMemo(() => (table.tables ? buildOrderPreview(table.tables, { items: cart.items, fulfillment: null, city_id: null }) : null), [table.tables, cart.items]);

  if (!cart.ready) {
    return (
      <div className="page narrow cart-page">
        <CartSkeleton />
      </div>
    );
  }
  if (cart.items.length === 0) {
    return (
      <div className="page narrow cart-page">
        <Empty />
      </div>
    );
  }

  const ok = preview?.orderable.length ?? 0;
  return (
    <>
      <div className="page narrow cart-page">
        {table.status === "failed" ? (
          <div className="card cart-empty" role="alert">
            <p>تعذّر تحميل أسعار السلة.</p>
            <button type="button" className="btn btn-secondary" onClick={table.retry}>
              حاول مرة ثانية
            </button>
          </div>
        ) : !preview ? (
          <CartSkeleton lines={cart.items.length} />
        ) : (
          <>
            <ul className="cart-lines">
              {preview.lines.map((line) => (
                <LineCard key={line.key} line={line} onChange={(q) => setLineQuantity(line.key, q)} onRemove={() => removeLine(line.key)} />
              ))}
            </ul>
            <section className="card cart-summary" aria-label="ملخص السلة">
              <p className="cart-sum-row">
                <span>{ok > 0 ? `القطع (${piecesWord(preview.orderable.reduce((n, l) => n + l.quantity, 0))})` : "القطع"}</span>
                <Money halalas={ok > 0 ? preview.subtotal.subtotal : null} />
              </p>
              {preview.subtotal.unpriced_count > 0 && preview.subtotal.priced_total > 0 && (
                <p className="hint">المجموع النهائي بعد تأكيد سعر {preview.subtotal.unpriced_count === 1 ? "بند" : "البنود"} اللي بلا سعر.</p>
              )}
              <p className="hint">رسوم الشحن والمدينة وطريقة الاستلام تختارها في إتمام الطلب، وما تدفع شي قبل تأكيدنا.</p>
            </section>
          </>
        )}
      </div>
      <ActionBar>
        {preview && ok === 0 ? (
          <p className="form-error actionbar-msg" role="alert">
            احذف البنود غير المتاحة أو أضف قطعة ثانية.
          </p>
        ) : null}
        <Link
          href="/checkout"
          className="btn btn-primary btn-lg"
          aria-disabled={!preview || ok === 0}
          onClick={(e) => {
            if (!preview || ok === 0) e.preventDefault();
          }}
        >
          أتمم الطلب
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </Link>
        <Link href="/parts" className="btn btn-secondary btn-lg">
          قطعة ثانية
        </Link>
      </ActionBar>
    </>
  );
}

