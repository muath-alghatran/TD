"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { useConfirm } from "@/components/admin/kit/ConfirmDialog";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { formatDayTime } from "@/components/admin/kit/time";
import { approvePolicyAction, savePolicyAction } from "@/lib/actions/admin/content";
import { MAX_POLICY_BODY } from "@/lib/validation/admin/content";
import { policyPath } from "./content-format";

export interface PolicyItem {
  slug: string;
  title: string;
  body: string | null;
  status: "draft" | "approved";
  version: number;
  approved_at: string | null;
}

function PolicyCard({ initial, canApprove }: { initial: PolicyItem; canApprove: boolean }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [saved, setSaved] = useState<PolicyItem>(initial);
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = title !== saved.title || body.trim() !== (saved.body ?? "").trim();
  const path = policyPath(saved.slug);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || !dirty) return;
    setError(null);
    start(async () => {
      const res = await savePolicyAction({ slug: saved.slug, title, body });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSaved(res.policy);
      setTitle(res.policy.title);
      setBody(res.policy.body ?? "");
      toast.show({
        message: res.policy.status === "draft" ? "انحفظت المسودة (نسخة جديدة)، وتنعتمد من القائد" : "انحفظت السياسة",
        tone: "success",
      });
    });
  }

  async function approve() {
    const ok = await confirm({
      title: `نعتمد «${saved.title}»؟`,
      details: [
        `تنعتمد النسخة ${saved.version} بنصها الحالي، وتختفي علامة «مسودة» من صفحتها في الموقع خلال ثوانٍ.`,
        "أي تعديل بعدها ينزل نسخة جديدة مسودة ويحتاج اعتمادك من جديد.",
      ],
      confirmLabel: "اعتمد السياسة",
      auditNote: "الاعتماد يُسجَّل باسمك وبوقته في سجل النشاط.",
    });
    if (!ok) return;
    const res = await approvePolicyAction({ slug: saved.slug, version: saved.version });
    if (!res.ok) {
      toast.show({ message: res.error, tone: "error" });
      return;
    }
    setSaved(res.policy);
    toast.show({ message: "انعتمدت السياسة وراحت علامة «مسودة» من صفحتها", tone: "success" });
  }

  const approved = saved.status === "approved";
  return (
    <article className="adm-cnt-card" aria-labelledby={`pol-${saved.slug}`}>
      {dialog}
      <header className="adm-cnt-policy-head">
        <h3 id={`pol-${saved.slug}`} className="adm-cnt-h3">
          {saved.title}
        </h3>
        <p className="adm-cnt-chips">
          <Chip tone={approved ? "ok" : "wait"}>{approved ? "معتمدة" : "مسودة"}</Chip>
          <Chip tone="outline">النسخة {saved.version}</Chip>
          {approved && saved.approved_at ? <span className="adm-cnt-sub">اعتُمدت {formatDayTime(saved.approved_at)}</span> : null}
        </p>
      </header>
      <form className="adm-cnt-form" onSubmit={submit} noValidate>
        <Field label="العنوان" required>
          {(p) => <input {...p} className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field label="النص" hint="فقرات يفصل بينها سطر فارغ. نص عادي بلا تنسيق. اتركه فارغاً إذا ما كتبه المالك بعد">
          {(p) => <textarea {...p} className="textarea" rows={10} maxLength={MAX_POLICY_BODY} value={body} onChange={(e) => setBody(e.target.value)} />}
        </Field>
        {error ? (
          <p className="adm-cnt-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="adm-cnt-btns">
          <button type="submit" className="btn btn-secondary" disabled={!dirty || pending} aria-busy={pending || undefined}>
            {pending ? "جارٍ الحفظ…" : "احفظ المسودة"}
          </button>
          {canApprove ? (
            <button type="button" className="btn btn-primary" onClick={approve} disabled={dirty || pending || approved || !saved.body?.trim()}>
              اعتمد السياسة
            </button>
          ) : null}
          {path ? (
            <Link className="btn btn-ghost" href={path} target="_blank" rel="noopener">
              افتح صفحتها في الموقع
            </Link>
          ) : null}
        </div>
        {canApprove && dirty ? <p className="adm-cnt-sub">احفظ المسودة أول، وبعدها يتفعّل «اعتمد السياسة».</p> : null}
        {canApprove && !dirty && !approved && !saved.body?.trim() ? <p className="adm-cnt-sub">ما تنعتمد سياسة بلا نص.</p> : null}
        {!canApprove ? <p className="adm-cnt-sub">اعتماد السياسة للقائد. بعد حفظ المسودة يراجعها ويعتمدها.</p> : null}
      </form>
    </article>
  );
}

/** السياسات: المشرف يعدّل المسودة، والقائد يعتمد (الحارس في القاعدة). المحتوى يكتبه المالك */
export function PoliciesManager({ initial, canApprove }: { initial: readonly PolicyItem[]; canApprove: boolean }) {
  return (
    <div className="adm-cnt-stack">
      {initial.map((p) => (
        <PolicyCard key={p.slug} initial={p} canApprove={canApprove} />
      ))}
    </div>
  );
}
