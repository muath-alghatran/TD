"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { restoreCatalogVersionAction } from "@/lib/actions/admin/catalog";
import type { VersionEntry } from "@/lib/db/admin/catalog";
import { resourceByTable, type ResourceDef } from "@/lib/validation/admin/catalog";
import { Chip } from "../kit/Chip";
import { EmptyState } from "../kit/EmptyState";
import { useConfirm } from "../kit/ConfirmDialog";
import { formatDayTime } from "../kit/time";
import { useToast } from "../kit/Toast";
import { useAdminHref } from "../shell/AdminHref";
import { changedFields, RESTORE_EFFECT, rowTitle, versionKind, VERSION_KIND_TEXT, type OptionsBySource } from "./format";

/**
 * سجل التعديلات مع «استرجع هذه النسخة» بتأكيد يقول ما سيحدث بالضبط. الاسترجاع يسجَّل نسخةً جديدة، فيمكن
 * التراجع عنه أيضاً. showRow يعرض اسم الصف ومورده (السجل العام)، وإلا السجل لصف واحد.
 */
export function VersionHistory({
  entries,
  options,
  showRow = false,
  emptyText,
}: {
  entries: readonly VersionEntry[];
  options: OptionsBySource;
  showRow?: boolean;
  emptyText?: string;
}) {
  const router = useRouter();
  const href = useAdminHref();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  async function restore(entry: VersionEntry, resource: ResourceDef) {
    const kind = versionKind(entry.before, entry.after);
    const name = rowTitle(resource, entry.before ?? entry.after, entry.row_key);
    const changes = kind === "update" ? changedFields(resource, entry.before, entry.after, options) : [];
    const ok = await confirm({
      title: `استرجاع «${name}»`,
      details: [
        RESTORE_EFFECT[kind],
        ...changes.map((c) => `${c.field.label}: ${c.after} ← ${c.before}`),
        "يتحدث الموقع خلال ثوانٍ، ويُسجَّل الاسترجاع نفسه في السجل فتقدر تتراجع عنه.",
      ],
      confirmLabel: "استرجع هذه النسخة",
    });
    if (!ok) return;
    const res = await restoreCatalogVersionAction({ version: entry.id });
    if (!res.ok) {
      toast.show({ message: res.error, tone: "error" });
      return;
    }
    toast.show({
      message: `رجع «${name}» كما كان`,
      tone: "success",
      undo: {
        onUndo: async () => {
          const back = res.restored.version == null ? null : await restoreCatalogVersionAction({ version: res.restored.version });
          if (back?.ok) router.refresh();
          else if (back) toast.show({ message: back.error, tone: "error" });
        },
      },
    });
    router.refresh();
  }

  if (entries.length === 0) {
    return (
      <EmptyState icon="rotateCcw" compact heading={3} title="ما فيه تعديلات مسجّلة">
        {emptyText ?? "أول تعديل يُحفظ يظهر هنا بالقديم والجديد، وتقدر ترجّع أي نسخة منه."}
      </EmptyState>
    );
  }

  return (
    <>
      <ol className="adm-cat-versions" aria-label="سجل التعديلات">
        {entries.map((entry) => {
          const resource = resourceByTable(entry.table_name);
          if (!resource) return null;
          const kind = versionKind(entry.before, entry.after);
          const changes = kind === "update" ? changedFields(resource, entry.before, entry.after, options) : [];
          const name = rowTitle(resource, entry.after ?? entry.before, entry.row_key);
          return (
            <li key={entry.id} className="adm-cat-version">
              <div className="adm-cat-version-top">
                <div className="adm-cat-version-meta">
                  <Chip tone={kind === "delete" ? "outline" : "neutral"}>{VERSION_KIND_TEXT[kind]}</Chip>
                  {showRow ? (
                    <span className="adm-cat-version-row">
                      {resource.label}:{" "}
                      {kind === "delete" ? (
                        <strong>{name}</strong>
                      ) : (
                        <Link href={href(`/catalog/${resource.key}/${encodeURIComponent(entry.row_key)}`)} className="adm-pr-link">
                          {name}
                        </Link>
                      )}
                    </span>
                  ) : null}
                  <span className="adm-cat-version-who">
                    {entry.actor_name ?? "النظام"} · <time dateTime={entry.at}>{formatDayTime(entry.at)}</time>
                  </span>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => restore(entry, resource)} aria-label={`استرجع نسخة ${name} قبل هذا ${VERSION_KIND_TEXT[kind]}`}>
                  استرجع هذه النسخة
                </button>
              </div>
              {changes.length > 0 ? (
                <ul className="adm-cat-changes">
                  {changes.map((c) => (
                    <li key={c.field.key}>
                      <span className="adm-cat-change-field">{c.field.label}</span>
                      <span className="adm-cat-change-old">{c.before}</span>
                      <span aria-hidden="true">←</span>
                      <span className="visually-hidden">صارت</span>
                      <span className="adm-cat-change-new">{c.after}</span>
                    </li>
                  ))}
                </ul>
              ) : kind === "update" ? (
                <p className="hint">لا فرق في الحقول المعروضة (تغيير داخلي).</p>
              ) : null}
            </li>
          );
        })}
      </ol>
      {dialog}
    </>
  );
}
