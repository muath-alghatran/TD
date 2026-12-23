import "server-only";
/**
 * بناء رسالة واتساب للطلب في الخادم (برومت v3.0 §5.3 والملحق ب 9.3 و11): القالب من message_templates
 * (وإن حُذف من القاعدة فنصه الأول من src/data/messages.ts وsrc/lib/admin/orders/templates.ts)، والبنود
 * والمبلغ من لقطة الاعتماد بعد الاعتماد وإلا من البنود الحالية، والوعد وساعة القطع من الإعدادات وجدول
 * استلام الناقل، ورابطا السياستين من NEXT_PUBLIC_SITE_URL. الرسالة نص للمعاينة والتعديل قبل النسخ والفتح.
 * لا تُنشأ رسالة بأسعار أو سياسات مخترعة: الناقص يسقط سطره.
 */
import { MESSAGE_TEMPLATES } from "@/data/messages";
import {
  ORDER_TEMPLATE_ROWS,
  FIXED_PAYMENT_LINE,
  type OrderMessageKey,
} from "@/lib/admin/orders/templates";
import {
  composeApprovalMessage,
  policyLinks,
  sar,
  templateKeyFor,
  type MessageItem,
} from "@/lib/admin/orders/message";
import { promiseLines } from "@/lib/admin/orders/promise";
import { awaitingFieldsText } from "@/lib/admin/orders/labels";
import { fillTemplate, PAYMENT_TYPE_LABELS } from "@/lib/data/messages";
import { SITE_URL } from "@/lib/data/documents";
import { formatRiyadhDay } from "@/lib/domain/working-hours";
import { formatSar } from "@/lib/money";
import { deadlinesOf, type OrderSettings } from "./orders";
import { eq, type Executor } from "../exec/types";
import type { ApprovalSnapshot } from "../types";

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? SITE_URL).replace(/\/$/, "");
}

async function templateBody(db: Executor, key: string): Promise<string | null> {
  const row = await db
    .selectOne("message_templates", {
      columns: ["key", "body"],
      filters: [eq("key", key)],
    })
    .catch(() => null);
  if (row) return row.body;
  const fallback = [...MESSAGE_TEMPLATES, ...ORDER_TEMPLATE_ROWS].find(
    (t) => t.key === key,
  );
  return fallback?.body ?? null;
}

export interface BuiltMessage {
  key: OrderMessageKey;
  text: string;
}

/** مفتاح قالب الاعتماد حسب نوع الدفع المحفوظ في الطلب */
export async function buildOrderMessage(
  db: Executor,
  requestId: string,
  requested: OrderMessageKey | "approval",
  settings: OrderSettings,
): Promise<BuiltMessage | null> {
  const r = await db.selectOne("requests", { filters: [eq("id", requestId)] });
  if (!r) return null;
  const items = await db.select("request_items", {
    filters: [eq("request_id", r.id)],
    order: [{ column: "sort" }],
  });
  const grades = await db.select("grades", { columns: ["key", "name"] });
  const gradeName = new Map(grades.map((g) => [g.key, g.name]));
  const snapshot: ApprovalSnapshot | null = r.approval_snapshot;

  const active = snapshot
    ? snapshot.items.map(
        (i): MessageItem => ({
          label: i.label,
          quantity: i.quantity,
          unit_price: i.unit_price,
          grade_name: i.grade ? (gradeName.get(i.grade) ?? null) : null,
        }),
      )
    : items
        .filter((i) => i.status === "active")
        .map(
          (i): MessageItem => ({
            label: i.label,
            quantity: i.quantity,
            unit_price: i.unit_price,
            grade_name: i.grade ? (gradeName.get(i.grade) ?? null) : null,
          }),
        );
  const removed = snapshot
    ? snapshot.removed_items.map((i) => i.label)
    : items.filter((i) => i.status !== "active").map((i) => i.label);

  const key: OrderMessageKey =
    requested === "approval"
      ? templateKeyFor(r.payment_type ?? "full")
      : requested;
  const body = await templateBody(db, key);
  if (!body) return null;

  const date = r.approved_date ?? r.slot_date;
  const time = r.approved_time ?? r.slot_time;
  const total = snapshot?.total ?? r.total;
  const amount = r.amount ?? total ?? 0;
  const dateText = date ? `${formatRiyadhDay(date)} (${date})` : null;
  const name = r.customer_name;

  if (key === "approved_online" || key === "approved_cash") {
    const originId = snapshot?.origin_id ?? r.origin_id;
    const origin = originId
      ? await db.selectOne("origins", {
          columns: ["id", "name"],
          filters: [eq("id", originId)],
        })
      : null;
    let pickupTime: string | null = null;
    if (originId && r.kind === "part" && r.fulfillment === "ship") {
      const pickups = await db
        .select("carrier_pickups", {
          filters: [eq("origin_id", originId)],
          order: [{ column: "pickup_time" }],
        })
        .catch(() => []);
      pickupTime = pickups[0]?.pickup_time ?? null;
    }
    const prepHours =
      originId === "riyadh"
        ? (settings.cutoff_prep_hours?.riyadh ?? null)
        : (settings.cutoff_prep_hours?.hail ?? null);
    const calendar = deadlinesOf(settings);
    const lines = promiseLines({
      days_min: snapshot?.promise.days_min ?? r.promise_days_min,
      days_max: snapshot?.promise.days_max ?? r.promise_days_max,
      originName: origin?.name ?? null,
      pickupTime: pickupTime ? pickupTime.slice(0, 5) : null,
      prepHours,
      calendar,
      now: Date.now(),
    });
    const text = composeApprovalMessage({
      templateBody: body,
      name,
      service: r.service_label,
      payment_type: r.payment_type ?? "full",
      amount,
      total,
      date: dateText,
      time,
      items: active,
      removed,
      shipping_fee: snapshot?.shipping_fee ?? r.shipping_fee,
      discount: snapshot?.discount_amount ?? r.discount_amount,
      promiseLine: lines.promiseLine,
      cutoffLine: lines.cutoffLine,
      originName: origin?.name ?? null,
      siteUrl: siteUrl(),
    });
    return { key, text };
  }

  const base = fillTemplate(body, {
    name,
    service: r.service_label,
    date: dateText ?? "",
    time: time ?? "",
    amount: total != null ? formatSar(total) : "",
    paymentType: PAYMENT_TYPE_LABELS[r.payment_type ?? "full"],
  });
  const extra: string[] = [];
  if (key === "awaiting_data" && (r.awaiting_fields?.length ?? 0) > 0)
    extra.push(`الناقص: ${awaitingFieldsText(r.awaiting_fields)}.`);
  if (key === "item_unavailable") {
    if (removed.length > 0) extra.push(`ما توفر: ${removed.join("، ")}.`);
    if (total != null) extra.push(`الإجمالي الجديد: ${sar(total)}`);
    const links = policyLinks(siteUrl());
    extra.push(`سياسة الاسترجاع: ${links.returns}`);
  }
  if (key === "payment_expired" || key === "item_unavailable")
    extra.push(FIXED_PAYMENT_LINE);
  const text = [
    base.replace(/\n{3,}/g, "\n\n"),
    ...(extra.length > 0 ? ["", ...extra] : []),
  ].join("\n");
  return { key, text };
}
