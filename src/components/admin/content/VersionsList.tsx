"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { useConfirm } from "@/components/admin/kit/ConfirmDialog";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { useToast } from "@/components/admin/kit/Toast";
import { formatDayTime } from "@/components/admin/kit/time";
import { restoreVersionAction } from "@/lib/actions/admin/content";
import { clip, isRestorable, TABLE_LABELS, versionSummary, versionTitle, type VersionView } from "./content-format";

/** سجل التعديلات: كل صف نسخة قبل التعديل، و«رجّع» يعيد الحال التي قبله بتأكيد (ويُسجَّل الرجوع نفسه) */
export function VersionsList({ rows, canRestore }: { rows: readonly VersionView[]; canRestore: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState<number | null>(null);

  async function restore(v: VersionView) {
    const title = clip(versionTitle(v), 70);
    const ok = await confirm({
      title: "نرجّع النسخة السابقة؟",
      details: [
        v.op === "insert"
          ? `«${title}» تنحذف (كانت إضافة جديدة).`
          : v.op === "delete"
            ? `«${title}» ترجع كما كانت قبل الحذف.`
            : `«${title}» ترجع بنصها قبل تعديل ${formatDayTime(v.at)}.`,
        "الموقع يتحدث خلال ثوانٍ، والرجوع نفسه يُسجَّل فتقدر تتراجع عنه.",
        ...(v.table === "policies" ? ["السياسة ترجع «مسودة» بنسخة جديدة ولا يرجع اعتمادها، والقائد يعتمدها من جديد."] : []),
      ],
      confirmLabel: "رجّع النسخة",
    });
    if (!ok) return;
    setBusy(v.id);
    const res = await restoreVersionAction({ version_id: v.id });
    setBusy(null);
    if (!res.ok) {
      toast.show({ message: res.error, tone: "error" });
      return;
    }
    toast.show({ message: res.deleted ? "انحذف العنصر وتحدّث الموقع" : "رجعت النسخة السابقة وتحدّث الموقع", tone: "success" });
    router.refresh();
  }

  if (rows.length === 0) {
    return (
      <EmptyState icon="clock" title="ما فيه تعديلات مسجّلة">
        كل تعديل على الأسئلة والسياسات والقوالب ونصوص السطحة يظهر هنا بنسخته السابقة، وتقدر ترجعها بضغطة.
      </EmptyState>
    );
  }
  return (
    <>
      {dialog}
      <ol className="adm-cnt-list" aria-label="سجل التعديلات">
        {rows.map((v) => (
          <li key={v.id} className="adm-cnt-item">
            <div className="adm-cnt-item-body">
              <p className="adm-cnt-q">{clip(versionTitle(v), 110)}</p>
              <p className="adm-cnt-chips">
                <Chip tone="outline">{TABLE_LABELS[v.table]}</Chip>
                <span className="adm-cnt-sub">{versionSummary(v)}</span>
              </p>
              <p className="adm-cnt-sub">
                {v.actor_name ?? "النظام"} · <time dateTime={v.at}>{formatDayTime(v.at)}</time>
              </p>
            </div>
            {canRestore && isRestorable(v) ? (
              <div className="adm-cnt-actions">
                <button type="button" className="btn btn-secondary" onClick={() => restore(v)} disabled={busy !== null} aria-busy={busy === v.id || undefined}>
                  {busy === v.id ? "جارٍ الرجوع…" : "رجّع هذي النسخة"}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
    </>
  );
}
