"use client";

import { useState } from "react";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import type { BookingRulesRow } from "@/lib/data/booking";
import type { GradeRow } from "@/lib/data/grades";
import { keyPackagePriceKey, type KeyPackageRow } from "@/lib/data/keys";
import type { MessageTemplateRow } from "@/lib/data/messages";
import type { TasfiyaOffer } from "@/lib/data/tasfiya";
import { setRole } from "@/lib/demo/auth";
import { useDemoRequests, useDemoRole, usePriceOverrides } from "@/lib/demo/hooks";
import { resolvePrice } from "@/lib/demo/prices";
import { addRequests, resetDemo } from "@/lib/demo/requests";
import { sampleRequests } from "@/lib/demo/samples";
import { ADMIN_STAGE_LABEL, KIND_LABEL, STAGE_ORDER } from "@/lib/demo/stages";
import type { DemoRole, RequestKind, RequestRow, RequestStage } from "@/lib/demo/types";
import { useHydrated } from "@/lib/local-store";
import { formatSar } from "@/lib/money";
import { motionAllowed } from "@/lib/motion";
import { slotLabel } from "@/lib/request-format";
import { PricesPanel } from "./PricesPanel";
import { RequestPanel } from "./RequestPanel";

const KINDS = Object.keys(KIND_LABEL) as RequestKind[];
const STAGES: RequestStage[] = [...STAGE_ORDER, "cancelled"];

function when(r: RequestRow): string {
  return slotLabel(r.approved_date ?? r.slot_date, r.approved_date ? r.approved_time : r.slot_time) ?? "—";
}

function amount(r: RequestRow): string {
  return r.amount !== null ? `${formatSar(r.amount)} ر.س` : "—";
}

/**
 * لوحة التحكم التجريبية: مبدّل الدور، والطلبات (جدول بفلاتر النوع والحالة، وبطاقات على الجوال،
 * وتفاصيل الطلب المختار جنب الجدول على الكمبيوتر)، والأسعار للمدير، و«طلبات مثال» و«تصفير».
 */
export function AdminDashboard({
  keyPackage,
  offers,
  grades,
  templates,
  rules,
}: {
  keyPackage: KeyPackageRow;
  offers: TasfiyaOffer[];
  grades: GradeRow[];
  templates: MessageTemplateRow[];
  rules: BookingRulesRow;
}) {
  const hydrated = useHydrated();
  const requests = useDemoRequests();
  const role = useDemoRole();
  const overrides = usePriceOverrides();
  const [tab, setTab] = useState<"requests" | "prices">("requests");
  const [kind, setKind] = useState<RequestKind | "all">("all");
  const [stage, setStageFilter] = useState<RequestStage | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const visible = requests.filter((r) => (kind === "all" || r.kind === kind) && (stage === "all" || r.stage === stage));
  const selected = requests.find((r) => r.id === selectedId) ?? null;
  const counts = {
    waiting: requests.filter((r) => r.stage === "requested").length,
    approved: requests.filter((r) => r.stage === "confirmed").length,
    working: requests.filter((r) => ["paid", "prep", "install", "ready"].includes(r.stage)).length,
    delivered: requests.filter((r) => r.stage === "delivered").length,
  };
  const keyPrice = resolvePrice(keyPackage.price, overrides, keyPackagePriceKey(keyPackage.slug));
  const effectiveTab = role === "manager" ? tab : "requests";

  function select(id: string) {
    setSelectedId(id);
    // على الجوال والآيباد التفاصيل تحت القائمة — ننزل لها، وبلا تمرير ناعم إذا طلب الجهاز تقليل الحركة
    // (behavior الممرَّر من هنا يتجاوز scroll-behavior في CSS، فالقرار هنا لا هناك)
    if (window.matchMedia("(max-width: 1023px)").matches) {
      const behavior: ScrollBehavior = motionAllowed("motion") ? "smooth" : "auto";
      requestAnimationFrame(() => document.getElementById("adm-panel")?.scrollIntoView({ behavior, block: "start" }));
    }
  }

  if (!hydrated) return <div className="adm-skeleton" aria-hidden="true" />;

  const panel = selected && (
    <div id="adm-panel" className="adm-side">
      <RequestPanel
        key={selected.id}
        request={selected}
        role={role}
        templates={templates}
        rules={rules}
        suggestedAmount={selected.kind === "keys" ? keyPrice : null}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );

  return (
    <div className="adm">
      <header className="adm-top">
        <div>
          <h1 className="adm-title">لوحة التحكم</h1>
          <p className="hint" style={{ marginTop: 2 }}>
            افتح الموقع في نافذة ثانية على نفس الجهاز، وكل تغيير هنا يوصله فوراً.
          </p>
        </div>
        <div className="adm-role">
          <Choice<DemoRole>
            legend="الدور"
            name="role"
            variant="seg"
            value={role}
            onChange={(r) => void setRole(r)}
            options={[
              { value: "manager", label: "المدير" },
              { value: "supervisor", label: "المشرف" },
            ]}
          />
        </div>
      </header>

      <div className="adm-tools">
        <nav className="layers" aria-label="أقسام اللوحة">
          <button type="button" className="lay" aria-pressed={effectiveTab === "requests"} onClick={() => setTab("requests")}>
            الطلبات
          </button>
          {role === "manager" && (
            <button type="button" className="lay" aria-pressed={effectiveTab === "prices"} onClick={() => setTab("prices")}>
              الأسعار
            </button>
          )}
        </nav>
        <div className="adm-buttons">
          <button type="button" className="btn btn-secondary" onClick={() => void addRequests(sampleRequests())}>
            <Icon name="plus" size={18} />
            طلبات مثال
          </button>
          {confirmReset ? (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  void resetDemo();
                  setSelectedId(null);
                  setConfirmReset(false);
                }}
              >
                <Icon name="trash" size={18} />
                أكيد، امسح كل شي
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)}>
                تراجع
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(true)}>
              <Icon name="trash" size={18} />
              تصفير
            </button>
          )}
        </div>
      </div>

      {effectiveTab === "prices" ? (
        <PricesPanel keyPackage={keyPackage} offers={offers} grades={grades} />
      ) : (
        <>
          <dl className="adm-stats">
            <div>
              <dt>بانتظار الاعتماد</dt>
              <dd className="t-data">{counts.waiting}</dd>
            </div>
            <div>
              <dt>معتمد بانتظار الدفع</dt>
              <dd className="t-data">{counts.approved}</dd>
            </div>
            <div>
              <dt>قيد التنفيذ</dt>
              <dd className="t-data">{counts.working}</dd>
            </div>
            <div>
              <dt>تم التسليم</dt>
              <dd className="t-data">{counts.delivered}</dd>
            </div>
          </dl>

          <div className="adm-filters">
            <div>
              <label className="label" htmlFor="f-kind">
                النوع
              </label>
              <select id="f-kind" value={kind} onChange={(e) => setKind(e.target.value as RequestKind | "all")}>
                <option value="all">الكل</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="f-stage">
                الحالة
              </label>
              <select id="f-stage" value={stage} onChange={(e) => setStageFilter(e.target.value as RequestStage | "all")}>
                <option value="all">الكل</option>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {ADMIN_STAGE_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={`adm-body${selected ? " has-panel" : ""}`}>
            <div className="adm-list">
              {visible.length === 0 ? (
                <div className="card empty">
                  <span className="box-ic">
                    <Icon name="clipboardList" size={22} />
                  </span>
                  <div className="t-disp" style={{ fontSize: 18 }}>
                    {requests.length === 0 ? "ما فيه طلبات بعد" : "ما فيه طلبات بهذا الفلتر"}
                  </div>
                  <p>{requests.length === 0 ? "أرسل طلب من الموقع في نافذة ثانية، أو اضغط «طلبات مثال»." : "غيّر الفلتر أو اختر «الكل»."}</p>
                </div>
              ) : (
                <>
                  {/* الآيباد والكمبيوتر: جدول */}
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th scope="col">النوع</th>
                        <th scope="col">العميل</th>
                        <th scope="col">السيارة</th>
                        <th scope="col">الموعد</th>
                        <th scope="col">المبلغ</th>
                        <th scope="col">الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((r) => (
                        <tr key={r.id} className={r.id === selectedId ? "is-selected" : undefined}>
                          <td>
                            <button type="button" className="adm-row-btn" onClick={() => select(r.id)} aria-pressed={r.id === selectedId}>
                              <b>{KIND_LABEL[r.kind]}</b>
                              <span className="adm-cell-sub">{r.service_label}</span>
                            </button>
                          </td>
                          <td>
                            {r.customer_name}
                            <span className="adm-cell-sub t-data">{r.customer_phone}</span>
                          </td>
                          <td>{r.vehicle_label}</td>
                          <td>{when(r)}</td>
                          <td className="t-data">{amount(r)}</td>
                          <td>
                            <span className={`tag ${r.stage === "cancelled" ? "tag-dashed" : r.stage === "requested" ? "tag-outline" : "tag-accent"}`}>
                              {ADMIN_STAGE_LABEL[r.stage]}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* الجوال: بطاقات */}
                  <ul className="adm-cards">
                    {visible.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          className={`card adm-card${r.id === selectedId ? " is-selected" : ""}`}
                          onClick={() => select(r.id)}
                          aria-pressed={r.id === selectedId}
                        >
                          <span className="adm-card-top">
                            <b>
                              {KIND_LABEL[r.kind]}: {r.service_label}
                            </b>
                            <span className={`tag ${r.stage === "cancelled" ? "tag-dashed" : r.stage === "requested" ? "tag-outline" : "tag-accent"}`}>
                              {ADMIN_STAGE_LABEL[r.stage]}
                            </span>
                          </span>
                          <span className="adm-card-line">
                            {r.customer_name}، {r.vehicle_label}
                          </span>
                          <span className="adm-card-line">
                            {when(r)}
                            {r.amount !== null && <span className="t-data">، {amount(r)}</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            {panel}
          </div>
        </>
      )}
    </div>
  );
}
