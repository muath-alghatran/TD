import { Money } from "@/components/cart/Money";
import { Icon } from "@/components/ui/Icon";
import { SHIPPING_FEE_NOTE, SHIPPING_PENDING_TEXT, type OrderPreview } from "@/lib/db/orders/preview";
import { piecesWord } from "@/lib/db/orders/cart";
import type { Fulfillment } from "@/lib/domain/types";

/** رسوم الشحن سطراً واحداً: رقم يلتزم به المركز، أو «مجاني»، أو «بعد التأكيد» */
function ShippingRow({ preview }: { preview: OrderPreview }) {
  const s = preview.shipping;
  if (s.state === "choose_city") {
    return (
      <p className="co-sum-row">
        <span>رسوم الشحن</span>
        <span className="hint">اختر المدينة</span>
      </p>
    );
  }
  if (s.state === "blocked") return null;
  return (
    <>
      <p className="co-sum-row">
        <span>رسوم الشحن</span>
        {s.free ? <b>مجاني</b> : <Money halalas={s.fee} pending={SHIPPING_PENDING_TEXT} />}
      </p>
      <p className="hint">{SHIPPING_FEE_NOTE}.{s.state === "needs_quote" && s.message ? ` ${s.message}` : ""}</p>
    </>
  );
}

/**
 * ملخص الطلب قبل الإرسال: البنود بأسعارها، ورسوم الشحن، والإجمالي، والوعد بمدى أيام العمل. السعر والرسوم
 * هنا معاينة، وما يلتزم به المركز هو ما تحسبه القاعدة عند الإرسال.
 */
export function OrderSummary({ preview, fulfillment }: { preview: OrderPreview; fulfillment: Fulfillment | null }) {
  const promise = preview.promise;
  return (
    <section className="card co-summary" aria-labelledby="co-summary-title">
      <h2 id="co-summary-title" className="co-h">
        ملخص الطلب
      </h2>
      <ul className="co-sum-lines">
        {preview.orderable.map((l) => (
          <li key={l.key} className="co-sum-row">
            <span>
              {l.name}
              {l.grade_name ? ` — ${l.grade_name}` : ""}
              <span className="hint"> × {l.quantity}</span>
            </span>
            <Money halalas={l.line_total} />
          </li>
        ))}
      </ul>
      <p className="co-sum-row">
        <span>القطع ({piecesWord(preview.orderable.reduce((n, l) => n + l.quantity, 0))})</span>
        <Money halalas={preview.subtotal.subtotal} />
      </p>
      {fulfillment === "ship" && <ShippingRow preview={preview} />}
      <p className="co-sum-row co-sum-total">
        <span>الإجمالي</span>
        <Money halalas={preview.total} />
      </p>
      {promise && (
        <div className="cell co-promise">
          <Icon name="truck" size={18} />
          <div>
            <p>
              <b>{promise.text}.</b>
            </p>
            <p className="hint">{promise.origin_text}</p>
            {promise.delivery_text && <p className="hint">{promise.delivery_text}.</p>}
            {promise.season_note && <p className="hint">{promise.season_note}</p>}
            {promise.legs.length > 1 && (
              <details className="co-legs">
                <summary>كيف حسبنا الموعد</summary>
                <ul>
                  {promise.legs.map((leg) => (
                    <li key={leg.label}>
                      {leg.label}: {leg.min === leg.max ? leg.min : `${leg.min}-${leg.max}`} أيام
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
