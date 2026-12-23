"use client";

import Link from "next/link";
import { Chip } from "@/components/admin/kit/Chip";
import { DataTable, type DataTableColumn } from "@/components/admin/kit/DataTable";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { StatCard, StatGrid } from "@/components/admin/kit/StatCard";
import { useAdminHref } from "@/components/admin/shell/AdminHref";
import { exportProfitCsvAction } from "@/lib/actions/admin/accounting";
import type { ProfitReport, ProfitReportRow } from "@/lib/db/types";
import { CsvButton } from "./CsvButton";
import { profitByDay, sar, summarizeProfit } from "./model";

/**
 * الربح التقديري (القائد وحده، برومت v3.0 §5.8): المبيعات المدفوعة صافية من المستردات ناقص تكلفة الشراء
 * المسجّلة وتكلفة الشحن (جداول التكلفة المستقلة). تقدير لا حساب ختامي: البنود بلا سعر شراء مسجّل لا تدخل
 * في التكلفة فيظهر تنبيه بعددها. الطلب هنا بيوم دفعه بتوقيت الرياض.
 */
export function ProfitView({ report }: { report: ProfitReport }) {
  const href = useAdminHref();
  const s = summarizeProfit(report.rows);
  const days = profitByDay(report.rows);

  const columns: DataTableColumn<ProfitReportRow>[] = [
    {
      key: "code",
      header: "الطلب",
      card: "title",
      sortValue: (r) => r.code,
      cell: (r) => (
        <Link href={href(`/orders/${encodeURIComponent(r.code)}`)} className="t-data" translate="no">
          {r.code}
        </Link>
      ),
    },
    { key: "day", header: "يوم الدفع", card: "sub", sortValue: (r) => r.paid_day, cell: (r) => <span className="t-data">{r.paid_day}</span> },
    { key: "sales", header: "المبيعات", numeric: true, sortValue: (r) => r.sales, cell: (r) => <span className="t-data">{sar(r.sales)}</span> },
    { key: "cost", header: "تكلفة الشراء", numeric: true, sortValue: (r) => r.purchase_cost, cell: (r) => <span className="t-data">{sar(r.purchase_cost)}</span> },
    { key: "ship", header: "تكلفة الشحن", numeric: true, sortValue: (r) => r.shipping_cost, cell: (r) => <span className="t-data">{sar(r.shipping_cost)}</span> },
    {
      key: "profit",
      header: "الربح التقديري",
      numeric: true,
      sortValue: (r) => r.sales - r.purchase_cost - r.shipping_cost,
      cell: (r) => <b className="t-data">{sar(r.sales - r.purchase_cost - r.shipping_cost)}</b>,
    },
    {
      key: "missing",
      header: "تنبيه",
      card: "badge",
      cell: (r) => (r.missing_cost > 0 ? <Chip tone="wait">{r.missing_cost.toLocaleString("en-US")} بند بلا سعر شراء</Chip> : <span className="acc-dim">—</span>),
    },
  ];

  return (
    <>
      <StatGrid label="ملخص الربح التقديري">
        <StatCard label="المبيعات (صافي)" value={sar(s.sales)} hint={`${s.orders.toLocaleString("en-US")} طلب مدفوع`} />
        <StatCard label="تكلفة الشراء" value={sar(s.purchase_cost)} />
        <StatCard label="تكلفة الشحن" value={sar(s.shipping_cost)} />
        <StatCard label="الربح التقديري" value={sar(s.profit)} tone="live" hint={s.margin_percent === null ? undefined : `هامش ${s.margin_percent.toLocaleString("en-US")}%`} />
      </StatGrid>

      {s.items_missing_cost > 0 ? (
        <p className="card acc-warn" role="note">
          <b>التقدير أعلى من الواقع:</b> {s.items_missing_cost.toLocaleString("en-US")} بند قطعة في {s.orders_missing_cost.toLocaleString("en-US")} طلب بلا سعر شراء مسجّل، فما دخلت تكلفتها. سجّل سعر الشراء من تفاصيل الطلب.
        </p>
      ) : null}

      {days.length > 1 ? (
        <section className="card" aria-labelledby="profit-days">
          <h2 id="profit-days" className="acc-h">
            حسب اليوم
          </h2>
          <ul className="acc-moves acc-days">
            {days.map((d) => (
              <li key={d.day}>
                <span className="t-data">{d.day}</span>
                <span>
                  <span className="t-data">{d.orders.toLocaleString("en-US")}</span> طلب
                </span>
                <span className="t-data">{sar(d.sales)}</span>
                <b className="t-data">{sar(d.profit)}</b>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <DataTable
        id="acc-profit"
        caption="الربح التقديري لكل طلب مدفوع"
        rows={report.rows}
        rowKey={(r) => r.request_id}
        columns={columns}
        views={false}
        search={{ label: "ابحث بالرمز", placeholder: "رمز الطلب", match: (r, q) => r.code.toLowerCase().includes(q) }}
        toolbar={<CsvButton label="صدّر CSV" run={() => exportProfitCsvAction({ from: report.from, to: report.to })} />}
        empty={
          <EmptyState icon="barChart" title="ما فيه طلبات مدفوعة بهذا المدى">
            وسّع المدى من الفلاتر. الربح يحسب من أول طلب مدفوع.
          </EmptyState>
        }
      />
    </>
  );
}
