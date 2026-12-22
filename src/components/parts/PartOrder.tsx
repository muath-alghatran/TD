"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { addToCart, useCart } from "@/components/cart/cart-store";
import { CartIcon } from "@/components/cart/CartIcon";
import { Quantity } from "@/components/cart/Quantity";
import { VehicleField, useVehicleChoice } from "@/components/requests/VehicleField";
import { ActionBar } from "@/components/shell/ActionBar";
import { Icon } from "@/components/ui/Icon";
import type { WarrantyRuleRow } from "@/data/warranty-rules";
import type { GradeKey } from "@/lib/data/grades";
import { AVAILABILITY_LINES } from "@/lib/data/parts";
import { WARRANTY_PENDING_LINE } from "@/lib/data/warranty";
import { cartLineKey, piecesWord, type CartLine } from "@/lib/db/orders/cart";
import { resolvePublicPrice, type PublicPrice } from "@/lib/db/prices/resolve";
import { CHOOSE_VEHICLE_TEXT, PRICE_PENDING_TEXT } from "@/lib/domain/pricing";
import { monthsWord } from "@/lib/format";
import { formatSar } from "@/lib/money";
import type { VehicleCatalog } from "@/lib/vehicle-choice";

/** جودة في صفحة القطعة — من جدول grades */
export interface GradeOption {
  key: GradeKey;
  name: string;
}

export interface PartOrderProps {
  part: { key: string; name: string; category_key: string };
  grades: GradeOption[];
  /** صفوف أسعار القطعة كلها (العام وتخصيصات الأجيال) من جدول القائد — فارغة مع إطفاء «إظهار الأسعار» */
  prices: readonly PublicPrice[];
  /** قواعد الضمان لفئة القطعة: مدة كل جودة حين لا يحددها صف السعر */
  warrantyRules: readonly Pick<WarrantyRuleRow, "category_key" | "grade_key" | "months">[];
  /** «شامل الضريبة» ما دام التسجيل الضريبي سارياً، وإلا null */
  vatNote: string | null;
  /** سطر الوعد: المصدر المرجّح ومدى أيام يغطي المصدرين */
  promise: { text: string; origin: string };
  catalog: VehicleCatalog;
}

interface GradeView {
  key: GradeKey;
  name: string;
  /** بالهللة بعد اختيار السيارة، أو null */
  price: number | null;
  priceText: string;
  warranty: string;
  availability: string;
  available: boolean | null;
}

/**
 * طلب القطعة من صفحتها (برومت v3.0 §4.2 و§4.3): سيارتك أولاً، ثم «وكالة» و«درجة أولى» جنب بعض وفي كل
 * واحدة السعر والضمان والتوفر، ثم الكمية و«أضف للسلة». السعر لسيارة العميل: سعر جيلها المخصص، ثم العام،
 * ثم «السعر بعد التأكيد»، وقبل اختيار السيارة «اختر سيارتك لعرض السعر» في السطر نفسه (ارتفاعه محجوز
 * فلا يتحرك ما تحته). الصفوف الخام تأتي من الخادم مع الصفحة الثابتة، والاختيار هنا بدالة السعر المشتركة.
 * طريقة الاستلام والمدينة والعنوان في إتمام الطلب.
 */
export function PartOrder({ part, grades, prices, warrantyRules, vatNote, promise, catalog }: PartOrderProps) {
  const choice = useVehicleChoice(catalog);
  const { chosen } = choice;
  const cart = useCart();

  // بلا أي سعر للقطعة في جدول القائد لا داعي لطلب السيارة قبل «السعر بعد التأكيد»
  const hasPrices = prices.some((p) => p.price !== null);
  const options: GradeView[] = grades.map((g) => {
    const resolved = resolvePublicPrice(
      prices,
      { item_type: "part", item_ref: part.key, grade: g.key, generation_id: chosen?.generation_id ?? null },
      { context: { category_key: part.category_key, grade: g.key }, rules: warrantyRules },
    );
    // بلا صف سعر: متوفرة بالطلب كما في الجدول الأول، وصف السعر يحدد التوفر متى وُجد
    const row = prices.find((p) => p.item_ref === part.key && p.grade === g.key && p.generation_id === null);
    const available = resolved.scope ? resolved.available : row ? row.available : true;
    const price = chosen || !hasPrices ? resolved.price : null;
    return {
      key: g.key,
      name: g.name,
      price,
      priceText: !hasPrices ? PRICE_PENDING_TEXT : !chosen ? CHOOSE_VEHICLE_TEXT : PRICE_PENDING_TEXT,
      warranty: resolved.warranty_months !== null ? `${monthsWord(resolved.warranty_months)}، يشمل التركيب عندنا` : WARRANTY_PENDING_LINE,
      availability: available === null ? AVAILABILITY_LINES.unknown : available ? AVAILABILITY_LINES.yes : AVAILABILITY_LINES.no,
      available,
    };
  });

  const [picked, setPicked] = useState<GradeKey | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [tried, setTried] = useState(false);
  const [added, setAdded] = useState<{ key: string; quantity: number } | null>(null);
  const [full, setFull] = useState(false);

  const firstAvailable = options.find((o) => o.available !== false) ?? options[0];
  const grade = options.find((o) => o.key === picked && o.available !== false) ?? firstAvailable;
  const ready = chosen !== null && grade !== undefined && grade.available !== false;

  const line: CartLine | null =
    chosen && grade
      ? {
          item_type: "part",
          item_ref: part.key,
          grade: grade.key,
          quantity,
          vehicle: { vehicle_slug: chosen.vehicle_slug, generation_id: chosen.generation_id, label: chosen.vehicle_label },
          name: part.name,
          grade_name: grade.name,
        }
      : null;
  // «أُضيفت» تبقى ما دام الاختيار نفسه (القطعة والجودة والسيارة): تغييره يرجّع زر الإضافة
  const justAdded = added !== null && line !== null && added.key === cartLineKey(line) ? added : null;
  const inCart = line ? (cart.items.find((i) => cartLineKey(i) === cartLineKey(line))?.quantity ?? 0) : 0;
  const addedText = justAdded ? `أضفنا «${part.name}» للسلة، وصار منها ${piecesWord(justAdded.quantity)}.` : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!ready || !line || !chosen) return;
    // سيارة القائمة تنحفظ في كراجي مع أول إضافة، فتبقى للطلب القادم
    const saved = choice.remember() ?? chosen;
    const result = addToCart({ ...line, vehicle: { vehicle_slug: saved.vehicle_slug, generation_id: saved.generation_id, label: saved.vehicle_label } });
    setFull(result.full);
    if (result.added) {
      setAdded({ key: cartLineKey(line), quantity: result.quantity });
      setQuantity(1);
      setTried(false);
    }
  }

  return (
    <>
      <form id="part-form" onSubmit={submit} noValidate aria-label={`طلب ${part.name}`}>
        <div className="form-block">
          <VehicleField
            catalog={catalog}
            choice={choice}
            legend="سيارتك"
            chipHint="السعر والتوافق حسب سيارتك"
            notListedNote="أضفها للسلة ونأكد لك السعر والتوفر بعد الطلب"
          />
          {tried && !chosen && (
            <p className="form-error" role="alert">
              اختر سيارتك عشان نعرض السعر ونأكد التوافق.
            </p>
          )}
        </div>

        <div className="form-block">
          <fieldset className="choice-set grade-pair">
            <legend className="label">الجودة</legend>
            <div className="grade-pair-row">
              {options.map((o) => (
                <label key={o.key} className={`choice-opt${o.available === false ? " is-disabled" : ""}`}>
                  <input
                    type="radio"
                    className="sr-only"
                    name="grade"
                    value={o.key}
                    checked={grade?.key === o.key}
                    disabled={o.available === false}
                    onChange={() => {
                      setPicked(o.key);
                      setAdded(null);
                    }}
                  />
                  <span className="choice-face grade-face">
                    <span className="choice-label">{o.name}</span>
                    <span className="grade-line">
                      <span className="grade-k">السعر</span>{" "}
                      <span className="grade-v grade-price" data-price={o.price ?? undefined}>
                        {o.price !== null ? (
                          <>
                            <b className="grade-amount t-data">{formatSar(o.price)}</b> ر.س{vatNote && <span className="grade-vat"> {vatNote}</span>}
                          </>
                        ) : (
                          o.priceText
                        )}
                      </span>
                    </span>
                    <span className="grade-line">
                      <span className="grade-k">الضمان</span> <span className="grade-v grade-warranty">{o.warranty}</span>
                    </span>
                    <span className="grade-line">
                      <span className="grade-k">التوفر</span>{" "}
                      <span className={`grade-v${o.available === true ? " is-ok" : o.available === false ? " is-out" : ""}`}>{o.availability}</span>
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="form-block part-qty">
          <div className="label" aria-hidden="true">
            الكمية
          </div>
          <Quantity value={quantity} onChange={setQuantity} label={`كمية ${part.name}`} />
          {/* السطر محجوز دائماً: عدد ما في السلة يُعرف بعد الترطيب، فلا يتحرك ما تحته حين يظهر */}
          <p className="hint part-incart">{inCart > 0 ? `في سلتك ${piecesWord(inCart)} من هذا الاختيار.` : ""}</p>
        </div>

        <p className="cell part-promise">
          <Icon name="truck" size={18} />
          <span>
            <b>{promise.text}.</b> {promise.origin}، والمصدر والتاريخ الأكيدان في رسالة التأكيد. والتوصيل لمدينتك تُضاف له أيام الشحن، وتشوفها مع الرسوم في إتمام الطلب.
          </span>
        </p>

        <div className="memo">
          <b>ما تدفع شي الحين.</b> أضف القطعة للسلة واختر طريقة الاستلام عند إتمام الطلب، ونأكد لك التوفر والسعر على واتساب مع رابط الدفع.
        </div>
        {/* يُعلَن لقارئ الشاشة، والنص الظاهر فوق الأزرار في شريط الإجراء */}
        <p className="sr-only" role="status" aria-live="polite">
          {addedText ?? ""}
        </p>
      </form>
      <ActionBar>
        {addedText && (
          <p className="actionbar-msg part-added">
            <Icon name="check" size={16} strokeWidth={2.2} />
            <span>{addedText}</span>
          </p>
        )}
        {full && !justAdded && (
          <p className="form-error actionbar-msg" role="alert">
            السلة ممتلئة. أتمم طلبك أو احذف بنداً منها أول.
          </p>
        )}
        {justAdded ? (
          <>
            <Link href="/cart" className="btn btn-primary btn-lg">
              <CartIcon size={20} />
              افتح السلة
            </Link>
            <Link href="/parts" className="btn btn-secondary btn-lg">
              قطعة ثانية
            </Link>
          </>
        ) : (
          <button type="submit" form="part-form" className="btn btn-primary btn-lg" aria-disabled={!ready}>
            <CartIcon size={20} />
            أضف للسلة
          </button>
        )}
      </ActionBar>
    </>
  );
}
