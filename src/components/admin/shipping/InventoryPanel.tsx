"use client";

import { useState } from "react";
import { adjustInventoryAction, receiveInventoryAction, saveInventoryItemAction } from "@/lib/actions/admin/shipping";
import type { InventoryView, loadInventory } from "@/lib/db/admin/shipping";
import { halalasToInput, parseSarInput } from "@/lib/validation/admin/prices";
import { Chip } from "../kit/Chip";
import { useConfirm } from "../kit/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../kit/DataTable";
import { Dialog } from "../kit/Dialog";
import { EmptyState } from "../kit/EmptyState";
import { Field, FormRow } from "../kit/Field";
import { LockedValue } from "../kit/LockedValue";
import { formatDayTime } from "../kit/time";
import { MOVE_REASON_LABELS, sar } from "./labels";
import { useRun } from "./use-run";

type Data = Awaited<ReturnType<typeof loadInventory>>;

/**
 * مخزون حائل (الملحق ب 8): الكمية والمحجوز وعند المندوب والمتاح لكل قطعة وجودة، واستلام شحنة التموين
 * بالعدّ (يزيد الكمية ويسجّل حركة)، والجرد (الكمية الجديدة بحركة تصحيح، ولا تنزل عن المحجوز)، والحركات.
 * التكلفة وإضافة الصنف للقائد وحده. لا تعبئة من ملف أسعار قديم: يبدأ فارغاً.
 */
export function InventoryPanel({ data, isLeader }: { data: Data; isLeader: boolean }) {
  const [receiving, setReceiving] = useState(false);
  const [editing, setEditing] = useState<InventoryView | "new" | null>(null);
  const [adjusting, setAdjusting] = useState<InventoryView | null>(null);

  const columns: DataTableColumn<InventoryView>[] = [
    {
      key: "name",
      header: "الصنف",
      card: "title",
      sortValue: (r) => r.name,
      cell: (r) => (
        <span>
          {r.name}
          <span className="adm-cell-sub num" dir="ltr">{r.sku}</span>
        </span>
      ),
    },
    { key: "grade", header: "الجودة", card: "meta", cell: (r) => r.grade_name ?? "—" },
    { key: "qty", header: "الكمية", card: "meta", numeric: true, sortValue: (r) => r.qty_hail, cell: (r) => r.qty_hail },
    { key: "res", header: "المحجوز", card: "meta", numeric: true, sortValue: (r) => r.qty_reserved, cell: (r) => r.qty_reserved },
    { key: "agent", header: "عند المندوب", card: "meta", numeric: true, cell: (r) => r.qty_agent ?? "—" },
    {
      key: "avail",
      header: "المتاح",
      card: "badge",
      numeric: true,
      sortValue: (r) => r.available_qty,
      cell: (r) => (r.available && r.available_qty > 0 ? <Chip tone="ok">{r.available_qty}</Chip> : <Chip tone="spec">{r.available ? "نفد" : "غير متاح"}</Chip>),
    },
    {
      key: "cost",
      header: "التكلفة",
      card: isLeader ? "meta" : "hidden",
      numeric: true,
      cell: (r) => (isLeader ? sar(r.cost) : <LockedValue reason="للقائد وحده">—</LockedValue>),
    },
    {
      key: "act",
      header: "إجراءات",
      hideHeader: true,
      card: "action",
      cell: (r) => (
        <span className="adm-sh-rowbtns">
          <button type="button" className="btn btn-ghost" onClick={() => setAdjusting(r)} aria-label={`جرد ${r.name}`}>
            جرد
          </button>
          {isLeader ? (
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(r)} aria-label={`عدّل ${r.name}`}>
              عدّل
            </button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="adm-sh-toolbar">
        <button type="button" className="btn btn-primary" onClick={() => setReceiving(true)} disabled={data.items.length === 0}>
          استلم شحنة التموين بالعدّ
        </button>
        {isLeader ? (
          <button type="button" className="btn btn-secondary" onClick={() => setEditing("new")}>
            أضف صنفاً
          </button>
        ) : null}
      </div>
      <DataTable<InventoryView>
        id="inventory"
        caption="مخزون حائل"
        rows={data.items}
        rowKey={(r) => r.id}
        columns={columns}
        search={{ label: "ابحث في المخزون", placeholder: "اسم الصنف أو رمزه", match: (r, q) => `${r.name} ${r.sku} ${r.part_name ?? ""}`.toLowerCase().includes(q) }}
        filters={[
          {
            key: "stock",
            label: "التوفر",
            chips: [
              { key: "in", label: "متوفر", test: (r) => r.available && r.available_qty > 0 },
              { key: "out", label: "نفد", test: (r) => r.available_qty === 0 },
            ],
          },
        ]}
        empty={
          <EmptyState icon="inbox" title="المخزون فاضي">
            {isLeader
              ? "أضف أصنافك واحداً واحداً (رمز الصنف والاسم والجودة)، ثم استلم شحنة التموين بالعدّ لتظهر الكميات."
              : "القائد يضيف الأصناف أول، ثم تستلم شحنة التموين بالعدّ لتظهر الكميات."}
          </EmptyState>
        }
      />

      <section aria-labelledby="inv-moves-h" className="adm-sh-moves">
        <h2 id="inv-moves-h" className="adm-sh-h2">آخر الحركات</h2>
        {data.moves.length === 0 ? (
          <p className="adm-cell-sub">ما فيه حركات بعد: الاستلام والجرد والحجز تظهر هنا بوقتها ومن سجّلها.</p>
        ) : (
          <ul className="adm-sh-move-list">
            {data.moves.map((m) => (
              <li key={m.id}>
                <span>{m.name}</span>
                <span className="num" dir="ltr">{m.qty > 0 ? `+${m.qty}` : m.qty}</span>
                <span className="adm-cell-sub">{MOVE_REASON_LABELS[m.reason as keyof typeof MOVE_REASON_LABELS] ?? m.reason} · {formatDayTime(m.at)}{m.actor_name ? ` · ${m.actor_name}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {receiving ? <ReceiveDialog data={data} onClose={() => setReceiving(false)} /> : null}
      {adjusting ? <AdjustDialog item={adjusting} onClose={() => setAdjusting(null)} /> : null}
      {editing ? <ItemDialog data={data} item={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function ReceiveDialog({ data, onClose }: { data: Data; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const { confirm, dialog } = useConfirm();
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [shipmentId, setShipmentId] = useState("");
  const lines = Object.entries(counts)
    .map(([id, v]) => ({ inventory_id: id, qty: Number(v.replace(/[^0-9]/g, "")) }))
    .filter((l) => l.qty > 0);

  async function submit() {
    const total = lines.reduce((s, l) => s + l.qty, 0);
    const ok = await confirm({
      title: "سجّل الاستلام بالعدّ؟",
      details: [`تزيد كمية حائل لـ ${lines.length} صنف بإجمالي ${total} قطعة.`, "تُسجَّل حركة استلام لكل صنف باسمك ووقتها.", "ما يمكن التراجع من هنا: الغلط يصحَّح بالجرد."],
      confirmLabel: "سجّل الاستلام",
    });
    if (ok) run(() => receiveInventoryAction({ shipment_id: shipmentId || null, lines }), "زدنا الكميات بالعدّ", onClose);
  }

  return (
    <Dialog open onClose={onClose} labelledBy="inv-recv-t">
      <h2 id="inv-recv-t" className="adm-sh-h2">استلام شحنة التموين</h2>
      <p className="adm-cell-sub">اكتب الكمية التي عددتها فعلاً لكل صنف، واترك الباقي فارغاً.</p>
      {data.restock_shipments.length ? (
        <Field label="شحنة التموين" optional>
          {(p) => (
            <select {...p} className="input" value={shipmentId} onChange={(e) => setShipmentId(e.target.value)}>
              <option value="">بلا ربط بشحنة</option>
              {data.restock_shipments.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          )}
        </Field>
      ) : null}
      <ul className="adm-sh-count-list">
        {data.items.map((i) => (
          <li key={i.id}>
            <label htmlFor={`cnt-${i.id}`}>{i.name} <span className="adm-cell-sub num" dir="ltr">{i.sku}</span></label>
            <input id={`cnt-${i.id}`} className="input ltr-input" inputMode="numeric" value={counts[i.id] ?? ""} onChange={(e) => setCounts({ ...counts, [i.id]: e.target.value })} />
          </li>
        ))}
      </ul>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="adm-confirm-actions">
        <button type="button" className="btn btn-primary" onClick={submit} disabled={pending || lines.length === 0}>سجّل الاستلام</button>
        <button type="button" className="btn btn-secondary" onClick={onClose}>إلغاء</button>
      </div>
      {dialog}
    </Dialog>
  );
}

function AdjustDialog({ item, onClose }: { item: InventoryView; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const { confirm, dialog } = useConfirm();
  const [qty, setQty] = useState(String(item.qty_hail));
  const next = Number(qty.replace(/[^0-9]/g, ""));
  async function submit() {
    const ok = await confirm({
      title: `صحّح كمية ${item.name}؟`,
      details: [`الكمية الحالية ${item.qty_hail}، وتصير ${next}.`, "تُسجَّل حركة تصحيح بالفرق باسمك.", `المحجوز ${item.qty_reserved}: الكمية ما تنزل عنه.`],
      confirmLabel: "صحّح الكمية",
    });
    if (ok) run(() => adjustInventoryAction({ inventory_id: item.id, qty: next }), "صحّحنا الكمية", onClose);
  }
  return (
    <Dialog open onClose={onClose} labelledBy="inv-adj-t">
      <h2 id="inv-adj-t" className="adm-sh-h2">جرد {item.name}</h2>
      <Field label="الكمية الفعلية في حائل">
        {(p) => <input {...p} className="input ltr-input" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />}
      </Field>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="adm-confirm-actions">
        <button type="button" className="btn btn-primary" onClick={submit} disabled={pending || qty.trim() === "" || next === item.qty_hail}>صحّح الكمية</button>
        <button type="button" className="btn btn-secondary" onClick={onClose}>إلغاء</button>
      </div>
      {dialog}
    </Dialog>
  );
}

function ItemDialog({ data, item, onClose }: { data: Data; item: InventoryView | null; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const [sku, setSku] = useState(item?.sku ?? "");
  const [name, setName] = useState(item?.name ?? "");
  const [partKey, setPartKey] = useState(item?.part_key ?? "");
  const [grade, setGrade] = useState(item?.grade ?? "");
  const [supplier, setSupplier] = useState(item?.supplier_code ?? "");
  const [cost, setCost] = useState(halalasToInput(item?.cost));
  const [available, setAvailable] = useState(item?.available ?? true);
  function submit() {
    const c = cost.trim() === "" ? { ok: true as const, halalas: null } : parseSarInput(cost);
    if (!c.ok) return;
    run(
      () => saveInventoryItemAction({ inventory_id: item?.id ?? null, sku, name, part_key: partKey || null, grade: grade || null, supplier_code: supplier || null, available, cost: c.halalas }),
      "حفظنا الصنف",
      onClose,
    );
  }
  return (
    <Dialog open onClose={onClose} labelledBy="inv-item-t">
      <h2 id="inv-item-t" className="adm-sh-h2">{item ? "عدّل الصنف" : "صنف جديد"}</h2>
      <FormRow cols={2}>
        <Field label="رمز الصنف" required>{(p) => <input {...p} className="input ltr-input" value={sku} onChange={(e) => setSku(e.target.value)} />}</Field>
        <Field label="الاسم" required>{(p) => <input {...p} className="input" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      </FormRow>
      <FormRow cols={3}>
        <Field label="نوع القطعة" optional>
          {(p) => (
            <select {...p} className="input" value={partKey} onChange={(e) => setPartKey(e.target.value)}>
              <option value="">غير محدد</option>
              {data.parts.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
            </select>
          )}
        </Field>
        <Field label="الجودة" optional>
          {(p) => (
            <select {...p} className="input" value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">غير محددة</option>
              {data.grades.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
            </select>
          )}
        </Field>
        <Field label="المورد" optional>
          {(p) => (
            <select {...p} className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
              <option value="">بلا مورد</option>
              {data.suppliers.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
            </select>
          )}
        </Field>
      </FormRow>
      <Field label="التكلفة للقطعة (ريال)" optional hint="للقائد وحده، ولا تظهر لغيره ولا للعميل">
        {(p) => <input {...p} className="input ltr-input" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />}
      </Field>
      <label className="adm-check"><input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} /> متاح للبيع</label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="adm-confirm-actions">
        <button type="button" className="btn btn-primary" onClick={submit} disabled={pending}>احفظ الصنف</button>
        <button type="button" className="btn btn-secondary" onClick={onClose}>إلغاء</button>
      </div>
    </Dialog>
  );
}
