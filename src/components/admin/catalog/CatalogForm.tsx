"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { deleteCatalogAction, restoreCatalogVersionAction, saveCatalogAction } from "@/lib/actions/admin/catalog";
import type { CatalogRow } from "@/lib/db/admin/catalog";
import {
  formValueOf,
  resourceByKey,
  resourceSchema,
  firstCatalogIssue,
  valuesFromForm,
  writableFields,
  type FieldDef,
  type ResourceDef,
} from "@/lib/validation/admin/catalog";
import { useConfirm } from "../kit/ConfirmDialog";
import { Field } from "../kit/Field";
import { useToast } from "../kit/Toast";
import { useAdminHref } from "../shell/AdminHref";
import { ImageField } from "./ImageField";
import { displayValue, optionsOf, rowTitle, type OptionsBySource } from "./format";

type FormState = Record<string, string | boolean>;

function initialState(resource: ResourceDef, row: CatalogRow | null): FormState {
  const state: FormState = {};
  for (const f of resource.fields) state[f.key] = f.kind === "bool" && !row ? defaultBool(resource, f) : formValueOf(f, row?.[f.key]);
  return state;
}

/** القيم الافتراضية لإضافة صف كما في القاعدة: الخدمات والأطقم والعروض تبدأ منشورة، والقطع والفئات والموديلات لا */
function defaultBool(resource: ResourceDef, f: FieldDef): boolean {
  return f.key === "published" && ["services", "key-sets", "offers"].includes(resource.key);
}

/**
 * نموذج إضافة صف كتالوج أو تعديله من مواصفة المورد: التحقق في المتصفح بنفس مخطط الخادم (والخادم يعيده)،
 * والخطأ بجانب حقله مع تركيز أول حقل خاطئ. بعد الحفظ إشعار «انحفظ» مع «تراجع» (استرجاع النسخة الجديدة)، ثم
 * يتحدث الموقع خلال ثوانٍ. الحذف بتأكيد يقول ما يحدث بالضبط ويبقى في السجل فيُسترجع.
 */
export function CatalogForm({
  resourceKey,
  mode,
  row,
  rowKey,
  options,
}: {
  resourceKey: string;
  mode: "create" | "update";
  row: CatalogRow | null;
  rowKey: string | null;
  options: OptionsBySource;
}) {
  const resource = resourceByKey(resourceKey) as ResourceDef;
  const router = useRouter();
  const href = useAdminHref();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [form, setForm] = useState<FormState>(() => initialState(resource, row));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const title = rowTitle(resource, row, rowKey ?? "");
  const listPath = `/catalog/${resource.key}`;

  const set = (key: string, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: "" } : e));
  };
  const fieldId = (key: string) => `${baseId}-${key}`;

  function fail(field: string | null, message: string) {
    if (field && resource.fields.some((f) => f.key === field)) {
      setErrors({ [field]: message });
      setFormError(null);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`#${CSS.escape(fieldId(field))}`)?.focus());
    } else {
      setErrors({});
      setFormError(message);
    }
  }

  async function undoVersion(version: number | null, then: () => void) {
    if (version == null) return;
    const res = await restoreCatalogVersionAction({ version });
    if (res.ok) {
      toast.show({ message: "رجع الصف كما كان", tone: "success" });
      then();
    } else toast.show({ message: res.error, tone: "error" });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const values = valuesFromForm(resource, mode, form);
    const parsed = resourceSchema(resource, mode).safeParse(values);
    if (!parsed.success) {
      const issue = firstCatalogIssue(parsed.error);
      fail(issue.field, issue.message);
      return;
    }
    start(async () => {
      const res = await saveCatalogAction({ resource: resource.key, mode, key: rowKey, values });
      if (!res.ok) {
        fail(res.field ?? null, res.error);
        return;
      }
      setErrors({});
      const name = String(parsed.data[resource.title as keyof typeof parsed.data] ?? res.saved.key);
      toast.show({
        message: mode === "create" ? `انضاف «${name}» ويوصل الموقع خلال ثوانٍ` : `انحفظ «${name}» ويوصل الموقع خلال ثوانٍ`,
        tone: "success",
        undo: { onUndo: () => undoVersion(res.saved.version, () => (mode === "create" ? router.push(href(listPath)) : router.refresh())) },
      });
      if (mode === "create") router.push(href(listPath));
      else router.refresh();
    });
  }

  async function remove() {
    if (!rowKey) return;
    const ok = await confirm({
      title: `حذف «${title}»`,
      details: [
        `يُحذف هذا الصف من ${resource.label} ويختفي من الموقع خلال ثوانٍ.`,
        "يبقى في سجل التعديلات، وتقدر ترجّعه بزر «استرجع هذه النسخة».",
        "إن كان مرتبطاً ببيانات ثانية (قطع أو أجيال أو أطقم) ما يُحذف ويقول لك السبب.",
      ],
      confirmLabel: "احذف الصف",
      tone: "danger",
      acknowledge: "فهمت أن الصف يختفي من الموقع",
    });
    if (!ok) return;
    start(async () => {
      const res = await deleteCatalogAction({ resource: resource.key, key: rowKey });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      toast.show({
        message: `انحذف «${title}»`,
        undo: { onUndo: () => undoVersion(res.version, () => router.refresh()) },
      });
      router.push(href(listPath));
    });
  }

  const editable = new Set(writableFields(resource, mode).map((f) => f.key));

  return (
    <form ref={formRef} className="adm-cat-form" onSubmit={submit} noValidate aria-busy={pending}>
      <div className="adm-cat-grid">
        {resource.fields.map((f) => {
          const id = fieldId(f.key);
          const locked = !editable.has(f.key);
          const wide = f.kind === "textarea" || f.kind === "tags" || f.kind === "bool";
          const error = errors[f.key] || null;
          const value = form[f.key];
          if (f.kind === "bool") {
            return (
              <div key={f.key} className={`adm-cat-wide${error ? " has-error" : ""}`}>
                <label className="adm-check" htmlFor={id}>
                  <input id={id} type="checkbox" checked={value === true} disabled={locked} onChange={(e) => set(f.key, e.target.checked)} aria-describedby={f.hint ? `${id}-hint` : undefined} />
                  <span>{f.label}</span>
                </label>
                {f.hint ? (
                  <p id={`${id}-hint`} className="hint adm-cat-boolhint">
                    {f.hint}
                  </p>
                ) : null}
                {error ? <p className="form-error">{error}</p> : null}
              </div>
            );
          }
          return (
            <Field key={f.key} id={id} className={wide ? "adm-cat-wide" : undefined} label={f.label} hint={f.hint} error={error} required={f.required && !locked}>
              {(p) => {
                if (locked) {
                  const text = f.kind === "tags" ? String(value) : f.kind === "select" ? displayValue(f, row?.[f.key] ?? value, options) : String(value);
                  return f.kind === "tags" ? (
                    <textarea {...p} className="textarea" readOnly rows={3} value={text} />
                  ) : (
                    <input {...p} className="input" readOnly dir={f.ltr ? "ltr" : undefined} value={text} />
                  );
                }
                if (f.image) {
                  return <ImageField controlProps={p} value={String(value)} onChange={(v) => set(f.key, v)} placeholder={f.placeholder} max={f.max} />;
                }
                if (f.kind === "textarea" || f.kind === "tags") {
                  return (
                    <textarea
                      {...p}
                      className="textarea"
                      rows={f.kind === "tags" ? 4 : 3}
                      maxLength={f.kind === "tags" ? undefined : f.max}
                      value={String(value)}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                  );
                }
                if (f.kind === "select") {
                  const opts = optionsOf(f, options);
                  return (
                    <select {...p} className="input" value={String(value)} onChange={(e) => set(f.key, e.target.value)}>
                      {f.nullable ? <option value="">— بلا —</option> : <option value="">اختر…</option>}
                      {opts.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  );
                }
                return (
                  <input
                    {...p}
                    className="input"
                    type="text"
                    inputMode={f.kind === "int" ? "numeric" : undefined}
                    dir={f.ltr || f.kind === "int" ? "ltr" : undefined}
                    autoComplete="off"
                    maxLength={f.kind === "int" ? 8 : f.max}
                    placeholder={f.placeholder}
                    value={String(value)}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                );
              }}
            </Field>
          );
        })}
      </div>
      {formError ? (
        <p className="form-error" role="alert">
          {formError}
        </p>
      ) : null}
      <div className="adm-cat-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "جارٍ الحفظ…" : mode === "create" ? `أضف ${resource.singular}` : "احفظ التعديل"}
        </button>
        {mode === "update" && resource.canDelete ? (
          <button type="button" className="btn btn-ghost" onClick={remove} disabled={pending}>
            احذف الصف
          </button>
        ) : null}
      </div>
      {dialog}
    </form>
  );
}
