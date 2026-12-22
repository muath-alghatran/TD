"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Field, FormRow } from "@/components/admin/kit/Field";
import {
  addItemsAction,
  issueInvoiceAction,
  repairOptionsAction,
  requestDataAction,
  requestDiscountAction,
  rescheduleAction,
  transitionOrderAction,
} from "@/lib/actions/admin/orders";
import type { RequestStage } from "@/lib/domain/types";
import { ActionDialog } from "./ActionDialog";
import type { OrderCore, SlotRules } from "./types";
import { useRun } from "./use-run";

interface BaseProps {
  open: boolean;
  onClose: () => void;
  order: OrderCore;
}

/** جهّز، ركّب، جاهز: انتقال بتأكيد يقول الأثر */
export function StageDialog({
  open,
  onClose,
  order,
  to,
  title,
  confirmLabel,
  details,
  message,
}: BaseProps & {
  to: RequestStage;
  title: string;
  confirmLabel: string;
  details: ReactNode[];
  message: string;
}) {
  const run = useRun();
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`${title} ${order.code}`}
      confirmLabel={confirmLabel}
      details={details}
      onConfirm={() =>
        run(
          () =>
            transitionOrderAction({
              request_id: order.id,
              expected: order.stage,
              to,
            }),
          message,
        )
      }
    />
  );
}

/** «بانتظار بيانات منك»: يوقف عدّاد الرد حتى يكمل العميل */
export function RequestDataDialog({ open, onClose, order }: BaseProps) {
  const run = useRun();
  const [fields, setFields] = useState<("vin" | "address")[]>([]);
  const toggle = (f: "vin" | "address") =>
    setFields((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f],
    );
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`اطلب بيانات من عميل ${order.code}`}
      confirmLabel="أوقف الطلب بانتظار العميل"
      disabled={fields.length === 0}
      details={[
        "يصير الطلب «بانتظار بيانات العميل» ويقف عدّاد وعد الرد حتى يكمل بياناته.",
        "تجهّز رسالة للعميل من الأسفل تقول الناقص.",
      ]}
      onConfirm={() =>
        run(
          () =>
            requestDataAction({
              request_id: order.id,
              expected: order.stage,
              fields,
            }),
          "الطلب بانتظار بيانات العميل",
        )
      }
    >
      <fieldset className="adm-ord-fieldset">
        <legend className="label">وش الناقص؟</legend>
        <div className="adm-ord-radios">
          <label className="adm-check">
            <input
              type="checkbox"
              checked={fields.includes("vin")}
              onChange={() => toggle("vin")}
            />
            <span>رقم الهيكل</span>
          </label>
          <label className="adm-check">
            <input
              type="checkbox"
              checked={fields.includes("address")}
              onChange={() => toggle("address")}
            />
            <span>العنوان</span>
          </label>
        </div>
      </fieldset>
    </ActionDialog>
  );
}

/** «اطلب خصماً»: مبلغ أو نسبة وسبب، والقائد يقبل أو يرفض */
export function DiscountDialog({ open, onClose, order }: BaseProps) {
  const run = useRun();
  const [kind, setKind] = useState<"amount" | "percent">("amount");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`اطلب خصماً على الطلب ${order.code}`}
      confirmLabel="أرسل طلب الخصم للقائد"
      disabled={value.trim() === "" || reason.trim().length < 3}
      details={[
        "يصل طلب الخصم للقائد بسببه، وما يتغير السعر قبل قراره.",
        "إذا قبل صار الإجمالي الجديد في الطلب، وإذا رفض بقي السعر الثابت.",
      ]}
      onConfirm={() =>
        run(
          () =>
            requestDiscountAction({
              request_id: order.id,
              kind,
              value,
              reason,
            }),
          "أُرسل طلب الخصم للقائد",
        )
      }
    >
      <fieldset className="adm-ord-fieldset">
        <legend className="label">نوع الخصم</legend>
        <div className="adm-ord-radios">
          <label className="adm-check">
            <input
              type="radio"
              name="disc_kind"
              checked={kind === "amount"}
              onChange={() => setKind("amount")}
            />
            <span>مبلغ بالريال</span>
          </label>
          <label className="adm-check">
            <input
              type="radio"
              name="disc_kind"
              checked={kind === "percent"}
              onChange={() => setKind("percent")}
            />
            <span>نسبة مئوية</span>
          </label>
        </div>
      </fieldset>
      <FormRow cols={2}>
        <Field
          label={kind === "amount" ? "مبلغ الخصم (ر.س)" : "النسبة (1 إلى 99)"}
          required
        >
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
        </Field>
        <Field label="السبب" required>
          {(p) => (
            <input
              {...p}
              className="input"
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Field>
      </FormRow>
    </ActionDialog>
  );
}

/** «أجّل الموعد» مع السعة */
export function RescheduleDialog({
  open,
  onClose,
  order,
  rules,
}: BaseProps & { rules: SlotRules }) {
  const run = useRun();
  const [date, setDate] = useState(
    order.approved_date ?? order.slot_date ?? "",
  );
  const [time, setTime] = useState(
    order.approved_time ?? order.slot_time ?? "",
  );
  const [reason, setReason] = useState("");
  const closed =
    date !== "" &&
    rules.closed_weekdays.includes(new Date(`${date}T00:00:00Z`).getUTCDay());
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`أجّل موعد الطلب ${order.code}`}
      confirmLabel="أجّل الموعد"
      disabled={!/^\d{4}-\d{2}-\d{2}$/.test(date) || time === "" || closed}
      details={[
        "يتغير موعد الطلب بعد التحقق من سعة الموعد الجديد.",
        "تُسجَّل سبب التأجيل في سجل الطلب، وتتجهز لك رسالة العميل.",
      ]}
      onConfirm={() =>
        run(
          () =>
            rescheduleAction({
              request_id: order.id,
              date,
              time,
              reason: reason || null,
            }),
          "تم تأجيل الموعد",
        )
      }
    >
      <FormRow cols={2}>
        <Field
          label="التاريخ"
          error={closed ? "اليوم إجازة المركز" : null}
          required
        >
          {(p) => (
            <input
              {...p}
              type="date"
              className="input t-data"
              dir="ltr"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          )}
        </Field>
        <Field label="الوقت" required>
          {(p) => (
            <select
              {...p}
              className="input"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            >
              <option value="">اختر الموعد</option>
              {rules.periods.map((period) => (
                <optgroup key={period.name} label={period.name}>
                  {period.slots.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </Field>
      </FormRow>
      <Field label="سبب التأجيل" optional>
        {(p) => (
          <input
            {...p}
            className="input"
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
      </Field>
    </ActionDialog>
  );
}

/** «أصدر الفاتورة» حين يحق */
export function InvoiceDialog({ open, onClose, order }: BaseProps) {
  const run = useRun();
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`أصدر فاتورة الطلب ${order.code}`}
      confirmLabel="أصدر الفاتورة"
      details={[
        "تصدر فاتورة برقمها التسلسلي من بنود الطلب وضمان كل بند.",
        "يظهر رابط طباعتها ورابطها العام للعميل في صفحة الطلب.",
      ]}
      onConfirm={() =>
        run(() => issueInvoiceAction({ request_id: order.id }), "صدرت الفاتورة")
      }
    />
  );
}

interface Option {
  key: string;
  name: string;
}
interface Line {
  item_type: "part" | "labor";
  item_ref: string;
  grade: string;
  quantity: number;
}

/** «أضف بنود الإصلاح» بعد الفحص من قائمة الأسعار نفسها، وما لا سعر له يصير طلب تسعير */
export function AddItemsDialog({ open, onClose, order }: BaseProps) {
  const run = useRun();
  const [options, setOptions] = useState<{
    parts: Option[];
    labor: Option[];
    grades: Option[];
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([
    { item_type: "part", item_ref: "", grade: "", quantity: 1 },
  ]);

  useEffect(() => {
    if (!open || options) return;
    let live = true;
    void repairOptionsAction().then((r) => {
      if (!live) return;
      if (r.ok) setOptions(r);
      else setLoadError(r.error);
    });
    return () => {
      live = false;
    };
  }, [open, options]);

  const patch = (i: number, p: Partial<Line>) =>
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...p } : l)));
  const valid = lines.every(
    (l) => l.item_ref !== "" && (l.item_type === "labor" || l.grade !== ""),
  );

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      wide
      title={`أضف بنود إصلاح للطلب ${order.code}`}
      confirmLabel="أضف البنود للطلب"
      disabled={!valid || !options}
      details={[
        "تدخل البنود بسعر القائمة لسيارة الطلب وتتثبت أسعارها.",
        "البند بلا سعر في القائمة يصير طلب تسعير للقائد ويبقى الإجمالي ناقصاً حتى يسعّره.",
      ]}
      onConfirm={() =>
        run(
          () =>
            addItemsAction({
              request_id: order.id,
              items: lines.map((l) => ({
                item_type: l.item_type,
                item_ref: l.item_ref,
                grade: l.item_type === "part" ? l.grade : null,
                quantity: l.quantity,
              })),
            }),
          "أُضيفت البنود للطلب",
        )
      }
    >
      {loadError ? <p className="form-error">{loadError}</p> : null}
      {lines.map((line, i) => (
        <div key={i} className="adm-ord-line">
          <select
            className="input"
            aria-label="النوع"
            value={line.item_type}
            onChange={(e) =>
              patch(i, {
                item_type: e.target.value as Line["item_type"],
                item_ref: "",
                grade: "",
              })
            }
          >
            <option value="part">قطعة</option>
            <option value="labor">شغل يد</option>
          </select>
          <select
            className="input"
            aria-label="البند"
            value={line.item_ref}
            onChange={(e) => patch(i, { item_ref: e.target.value })}
          >
            <option value="">اختر</option>
            {(line.item_type === "part" ? options?.parts : options?.labor)?.map(
              (o) => (
                <option key={o.key} value={o.key}>
                  {o.name}
                </option>
              ),
            )}
          </select>
          {line.item_type === "part" ? (
            <select
              className="input"
              aria-label="الجودة"
              value={line.grade}
              onChange={(e) => patch(i, { grade: e.target.value })}
            >
              <option value="">الجودة</option>
              {options?.grades.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.name}
                </option>
              ))}
            </select>
          ) : (
            <span />
          )}
          <input
            className="input t-data"
            dir="ltr"
            type="number"
            min={1}
            max={20}
            aria-label="الكمية"
            value={line.quantity}
            onChange={(e) =>
              patch(i, {
                quantity: Math.min(
                  20,
                  Math.max(1, Number(e.target.value) || 1),
                ),
              })
            }
          />
          {lines.length > 1 ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                setLines((prev) => prev.filter((_, idx) => idx !== i))
              }
            >
              احذف
            </button>
          ) : (
            <span />
          )}
        </div>
      ))}
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() =>
          setLines((prev) => [
            ...prev,
            { item_type: "part", item_ref: "", grade: "", quantity: 1 },
          ])
        }
        disabled={lines.length >= 30}
      >
        أضف بنداً آخر
      </button>
    </ActionDialog>
  );
}
