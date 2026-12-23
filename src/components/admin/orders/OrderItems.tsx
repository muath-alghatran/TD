"use client";

import { Fragment, useState } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { DetailSection } from "@/components/admin/kit/DetailLayout";
import { Field, FormRow } from "@/components/admin/kit/Field";
import { LockedValue } from "@/components/admin/kit/LockedValue";
import {
  itemRestoreAction,
  itemUnavailableAction,
  matchItemAction,
  resolvePriceRequestAction,
} from "@/lib/actions/admin/orders";
import { ITEM_TYPE_LABELS } from "@/lib/admin/orders/labels";
import type { DetailItem, DetailPriceRequest } from "@/lib/db/admin/orders";
import type { RequestStage } from "@/lib/domain/types";
import { formatSar } from "@/lib/money";
import { useRun } from "./use-run";

function Price({
  value,
  isLeader,
}: {
  value: number | null;
  isLeader: boolean;
}) {
  if (value == null) return <span className="muted">بانتظار التسعير</span>;
  const text = <span className="t-data">{formatSar(value)} ر.س</span>;
  return isLeader ? text : <LockedValue>{text}</LockedValue>;
}

/** مطابقة قطعة داخل جدول البنود: رقمها المعتمد وبدائلها والماركة، تظهر مفتوحة لما لم يُطابَق بعد */
function MatchForm({ item, onDone }: { item: DetailItem; onDone: () => void }) {
  const run = useRun();
  const [number, setNumber] = useState(item.part_number ?? "");
  const [brand, setBrand] = useState(item.brand ?? "");
  const [alts, setAlts] = useState(item.alternatives.join("، "));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alternatives = alts
    .split(/[،,\n]/)
    .map((a) => a.trim())
    .filter(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await run(
      () =>
        matchItemAction({
          item_id: item.id,
          part_number: number,
          brand: brand || null,
          alternatives,
        }),
      "حُفظت مطابقة القطعة",
    );
    setBusy(false);
    if (err) setError(err);
    else onDone();
  }

  return (
    <form className="adm-ord-pr" onSubmit={(e) => void submit(e)}>
      <p className="adm-ord-pr-title">
        طابق القطعة: <b>{item.label}</b>
        {item.vehicle_label ? ` — ${item.vehicle_label}` : ""}
      </p>
      <FormRow cols={3}>
        <Field label="رقم القطعة المعتمد" error={error} required>
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              value={number}
              maxLength={60}
              onChange={(e) => setNumber(e.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="الماركة" optional>
          {(p) => (
            <input
              {...p}
              className="input"
              value={brand}
              maxLength={60}
              onChange={(e) => setBrand(e.target.value)}
            />
          )}
        </Field>
        <Field label="البدائل" hint="افصل بينها بفاصلة" optional>
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              value={alts}
              onChange={(e) => setAlts(e.target.value)}
            />
          )}
        </Field>
      </FormRow>
      <div className="adm-ord-row-actions">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={number.trim() === "" || busy}
          aria-busy={busy || undefined}
        >
          احفظ المطابقة
        </button>
        {item.matched ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onDone}
            disabled={busy}
          >
            إلغاء التعديل
          </button>
        ) : null}
      </div>
    </form>
  );
}

function PriceRequestForm({ request }: { request: DetailPriceRequest }) {
  const run = useRun();
  const [price, setPrice] = useState("");
  const [scope, setScope] = useState<"generation" | "general" | "request">(
    request.has_generation ? "generation" : "general",
  );
  const [months, setMonths] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const warranty = months.trim() === "" ? null : Number(months);
    const err = await run(
      () =>
        resolvePriceRequestAction({
          price_request_id: request.id,
          price,
          scope,
          warranty_months: warranty,
        }),
      `سُعّر ${request.label}`,
    );
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <form className="adm-ord-pr" onSubmit={(e) => void submit(e)}>
      <p className="adm-ord-pr-title">
        سعّر: <b>{request.label}</b>
        {request.grade_name ? ` (${request.grade_name})` : ""}
      </p>
      <FormRow cols={3}>
        <Field label="السعر (ر.س)" error={error} required>
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          )}
        </Field>
        <Field label="لمن يُحفظ؟">
          {(p) => (
            <select
              {...p}
              className="input"
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
            >
              {request.has_generation ? (
                <option value="generation">لهذه السيارة</option>
              ) : null}
              <option value="general">سعر عام</option>
              <option value="request">لهذا الطلب فقط</option>
            </select>
          )}
        </Field>
        <Field label="الضمان بالأشهر" optional>
          {(p) => (
            <input
              {...p}
              className="input t-data"
              dir="ltr"
              inputMode="numeric"
              value={months}
              onChange={(e) => setMonths(e.target.value)}
            />
          )}
        </Field>
      </FormRow>
      <button
        type="submit"
        className="btn btn-primary"
        disabled={price.trim() === "" || busy}
        aria-busy={busy || undefined}
      >
        احفظ السعر
      </button>
    </form>
  );
}

/**
 * بنود الطلب (برومت v3.0 §5.3): السعر والجودة والضمان ثابتة (قفل للمشرف)، و«لم تتوفر» لكل بند قبل
 * الاعتماد (مع تراجع)، ومطابقة كل قطعة قبل الشحن، وللقائد «سعّر» لهذه السيارة أو سعر عام لما بلا سعر.
 */
export function OrderItems({
  items,
  removed,
  priceRequests,
  stage,
  kind,
  isLeader,
  canApprove,
  canMatch,
}: {
  items: DetailItem[];
  removed: { id: string; label: string }[];
  priceRequests: DetailPriceRequest[];
  stage: RequestStage;
  kind: string;
  isLeader: boolean;
  canApprove: boolean;
  canMatch: boolean;
}) {
  const run = useRun();
  const [editing, setEditing] = useState<string | null>(null);
  const beforeApproval = stage === "requested";
  const matchable =
    kind === "part" &&
    canMatch &&
    stage !== "delivered" &&
    stage !== "cancelled";

  return (
    <DetailSection title="البنود" id="items">
      {items.length === 0 ? (
        <p className="hint">
          الطلب بلا بنود نشطة
          {removed.length > 0 ? ": كل بنوده حُذفت (لم تتوفر)" : ""}. ما يتعتمد
          قبل ما يكون فيه بند.
        </p>
      ) : (
        <div className="adm-ord-tablewrap">
          {/* الأدوار مكتوبة لأن الجدول يصير صفوفاً مرصوصة على الجوال (display)، فيبقى جدولاً لقارئ الشاشة */}
          <table className="adm-ord-items" role="table">
            <caption className="visually-hidden">بنود الطلب</caption>
            <thead>
              <tr role="row">
                <th scope="col" role="columnheader">البند</th>
                <th scope="col" role="columnheader">الكمية</th>
                <th scope="col" role="columnheader">السعر</th>
                <th scope="col" role="columnheader">الضمان</th>
                {matchable ? <th scope="col" role="columnheader">المطابقة</th> : null}
                {beforeApproval && canApprove ? (
                  <th scope="col" role="columnheader">
                    <span className="visually-hidden">إجراءات</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <Fragment key={i.id}>
                  <tr role="row">
                    <th scope="row" role="rowheader">
                      <span className="adm-ord-item-name">{i.label}</span>
                      <span className="adm-ord-item-meta">
                        <Chip tone="outline">
                          {ITEM_TYPE_LABELS[i.item_type]}
                        </Chip>
                        {i.grade_name ? (
                          <Chip tone="neutral">{i.grade_name}</Chip>
                        ) : null}
                        {i.vehicle_label ? (
                          <span className="muted">{i.vehicle_label}</span>
                        ) : null}
                      </span>
                    </th>
                    <td role="cell" data-label="الكمية" className="t-data">{i.quantity}</td>
                    <td role="cell" data-label="السعر">
                      <Price value={i.unit_price} isLeader={isLeader} />
                      {i.unit_price != null && i.quantity > 1 ? (
                        <span className="muted t-data"> للواحدة</span>
                      ) : null}
                    </td>
                    <td role="cell" data-label="الضمان">
                      {i.warranty_months != null ? (
                        isLeader ? (
                          <span className="t-data">
                            {i.warranty_months} شهر
                          </span>
                        ) : (
                          <LockedValue>
                            <span className="t-data">
                              {i.warranty_months} شهر
                            </span>
                          </LockedValue>
                        )
                      ) : (
                        <span className="muted">غير محدد</span>
                      )}
                    </td>
                    {matchable ? (
                      <td role="cell" data-label="المطابقة">
                        {i.item_type === "part" ? (
                          i.matched ? (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() =>
                                setEditing(editing === i.id ? null : i.id)
                              }
                              aria-expanded={editing === i.id}
                            >
                              <span className="t-data" dir="ltr">
                                {i.part_number}
                              </span>
                              {i.brand ? ` · ${i.brand}` : ""}
                            </button>
                          ) : (
                            <Chip tone="wait">بلا مطابقة</Chip>
                          )
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    ) : null}
                    {beforeApproval && canApprove ? (
                      <td role="cell" className="adm-ord-item-act">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() =>
                            void run(
                              () =>
                                itemUnavailableAction({
                                  item_id: i.id,
                                  expected: stage,
                                }),
                              `حُذف «${i.label}» (لم تتوفر)`,
                              {
                                label: "تراجع",
                                onUndo: async () => {
                                  await itemRestoreAction({
                                    item_id: i.id,
                                    expected: stage,
                                  });
                                },
                              },
                            )
                          }
                        >
                          لم تتوفر
                        </button>
                      </td>
                    ) : null}
                  </tr>
                  {matchable &&
                  i.item_type === "part" &&
                  (!i.matched || editing === i.id) ? (
                    <tr role="row" className="adm-ord-item-sub">
                      <td role="cell" colSpan={6}>
                        <MatchForm item={i} onDone={() => setEditing(null)} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {removed.length > 0 ? (
        <div className="adm-ord-removed">
          <p className="label">حُذفت (لم تتوفر)</p>
          <ul>
            {removed.map((r) => (
              <li key={r.id}>
                <span>{r.label}</span>
                {beforeApproval && canApprove ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      void run(
                        () =>
                          itemRestoreAction({ item_id: r.id, expected: stage }),
                        `رجع «${r.label}» للطلب`,
                      )
                    }
                  >
                    ارجع البند للطلب
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {priceRequests.length > 0 ? (
        isLeader ? (
          <div className="adm-ord-prs">
            <h3 className="adm-ord-sub">بنود تنتظر تسعيرك</h3>
            {priceRequests.map((p) => (
              <PriceRequestForm key={p.id} request={p} />
            ))}
          </div>
        ) : (
          <p className="adm-ord-wait" role="status">
            بانتظار تسعير القائد: {priceRequests.map((p) => p.label).join("، ")}
            . يوصله تنبيه، وبعد تسعيره تكمل بالسعر الثابت.
          </p>
        )
      ) : null}
    </DetailSection>
  );
}
