"use client";

import { useRef, useState, useTransition } from "react";
import { Chip } from "@/components/admin/kit/Chip";
import { useConfirm } from "@/components/admin/kit/ConfirmDialog";
import { EmptyState } from "@/components/admin/kit/EmptyState";
import { Field } from "@/components/admin/kit/Field";
import { useToast } from "@/components/admin/kit/Toast";
import { formatDay } from "@/components/admin/kit/time";
import {
  deleteMediaAction,
  listLibraryAction,
  replaceLibraryImageAction,
  updateMediaAltAction,
  uploadLibraryImageAction,
} from "@/lib/actions/admin/media";
import type { LibraryImage, LibraryPage } from "@/lib/db/admin/media";
import { MediaError, prepareImage } from "@/lib/media";
import { extensionFor, MEDIA_MESSAGES } from "@/lib/media/types";
import { CONTENT_MESSAGES, LIBRARY_KINDS, LIBRARY_KIND_LABELS, MAX_ALT, type LibraryKind } from "@/lib/validation/admin/content";

type KindFilter = LibraryKind | "all";

function sizeText(bytes: number | null): string {
  if (bytes == null) return "";
  return bytes < 1024 ? `${bytes} بايت` : `${Math.round(bytes / 1024)} ك.ب`;
}

async function prepared(file: File): Promise<{ ok: true; form: FormData } | { ok: false; error: string }> {
  try {
    const out = await prepareImage(file);
    const form = new FormData();
    form.set("file", out.blob, `image.${extensionFor(out.type)}`);
    return { ok: true, form };
  } catch (error) {
    return { ok: false, error: error instanceof MediaError ? error.message : MEDIA_MESSAGES.decode };
  }
}

function ImageCard({
  image,
  canDelete,
  onChanged,
  onDeleted,
}: {
  image: LibraryImage;
  canDelete: boolean;
  onChanged: (next: LibraryImage) => void;
  onDeleted: (id: string) => void;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [alt, setAlt] = useState(image.alt);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = alt.trim() !== image.alt;

  function saveAlt(e: React.FormEvent) {
    e.preventDefault();
    if (!dirty || pending) return;
    setError(null);
    start(async () => {
      const res = await updateMediaAltAction({ id: image.id, alt });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onChanged({ ...image, alt: res.alt });
      setAlt(res.alt);
      toast.show({ message: "انحفظ النص البديل", tone: "success" });
    });
  }

  async function replace(file: File) {
    setError(null);
    const p = await prepared(file);
    if (!p.ok) {
      setError(p.error);
      return;
    }
    p.form.set("id", image.id);
    start(async () => {
      const res = await replaceLibraryImageAction(p.form);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.image) onChanged(res.image);
      toast.show({ message: "تبدّلت الصورة في مكانها، وصفحاتها تتحدث خلال ثوانٍ", tone: "success" });
    });
  }

  async function remove() {
    const ok = await confirm({
      title: "نحذف هذي الصورة؟",
      details: [
        `«${image.alt}» تنحذف من المكتبة والتخزين نهائياً.`,
        "أي صفحة تعرضها تفقدها، وما فيه تراجع بعد الحذف. إذا تبي تغيّرها بس، استخدم «استبدل الصورة».",
      ],
      confirmLabel: "احذف الصورة نهائياً",
      tone: "danger",
      acknowledge: "فهمت إن الحذف ما يتراجع عنه",
    });
    if (!ok) return;
    const res = await deleteMediaAction({ id: image.id });
    if (!res.ok) {
      toast.show({ message: res.error, tone: "error" });
      return;
    }
    onDeleted(image.id);
    toast.show({ message: "انحذفت الصورة", tone: "success" });
  }

  return (
    <li className="adm-cnt-media-card">
      {dialog}
      <div className="adm-cnt-media-thumb">
        {image.url ? (
          // رابط موقّع مؤقت أو data محلي: لا يمر على مُحسّن الصور
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.url} alt={image.alt} width={image.width ?? undefined} height={image.height ?? undefined} loading="lazy" decoding="async" />
        ) : (
          <span className="adm-cnt-sub">تعذّر عرض الصورة</span>
        )}
      </div>
      <p className="adm-cnt-chips">
        <Chip tone="outline">{LIBRARY_KIND_LABELS[image.kind as LibraryKind] ?? image.kind}</Chip>
        <span className="adm-cnt-sub">
          {image.width && image.height ? `${image.width}×${image.height}` : ""} {sizeText(image.bytes)}
        </span>
      </p>
      <form onSubmit={saveAlt} className="adm-cnt-media-alt">
        <Field label="النص البديل" required error={error}>
          {(p) => <input {...p} className="input" value={alt} maxLength={MAX_ALT} onChange={(e) => setAlt(e.target.value)} />}
        </Field>
        <button type="submit" className="btn btn-secondary" disabled={!dirty || pending || alt.trim().length === 0}>
          احفظ النص
        </button>
      </form>
      <p className="adm-cnt-sub">
        {image.uploader_name ?? "موظف"} · {formatDay(image.created_at)}
      </p>
      <div className="adm-cnt-btns">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="visually-hidden"
          tabIndex={-1}
          aria-label={`ملف الصورة البديلة لـ«${image.alt}»`}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void replace(f);
          }}
        />
        <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()} disabled={pending} aria-busy={pending || undefined}>
          استبدل الصورة
        </button>
        {canDelete ? (
          <button type="button" className="btn btn-secondary" onClick={remove} disabled={pending}>
            احذف
          </button>
        ) : null}
      </div>
    </li>
  );
}

/**
 * مكتبة الصور: رفع (يضغط المتصفح الصورة بإعادة رسم تحذف EXIF) بنص بديل إلزامي، وبحث في النص البديل، واستبدال
 * في مكان الصورة، وحذف للقائد. الروابط مؤقتة (حاوية خاصة)، فتتجدد مع كل فتح للصفحة.
 */
export function MediaLibrary({ initial, canDelete }: { initial: LibraryPage; canDelete: boolean }) {
  const toast = useToast();
  const [data, setData] = useState<LibraryPage>(initial);
  const [q, setQ] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [uploadKind, setUploadKind] = useState<LibraryKind>("catalog");
  const [alt, setAlt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const [loading, startList] = useTransition();

  function load(next: { q: string; kind: KindFilter; page: number }) {
    setListError(null);
    startList(async () => {
      const res = await listLibraryAction(next);
      if (!res.ok) {
        setListError(res.error);
        return;
      }
      setData(res.page);
    });
  }

  function upload(e: React.FormEvent) {
    e.preventDefault();
    if (uploading) return;
    setUploadError(null);
    if (alt.trim().length === 0) {
      setUploadError(CONTENT_MESSAGES.mediaAlt);
      return;
    }
    if (!file) {
      setUploadError(MEDIA_MESSAGES.empty);
      return;
    }
    const chosen = file;
    startUpload(async () => {
      const p = await prepared(chosen);
      if (!p.ok) {
        setUploadError(p.error);
        return;
      }
      p.form.set("kind", uploadKind);
      p.form.set("alt", alt);
      const res = await uploadLibraryImageAction(p.form);
      if (!res.ok) {
        setUploadError(res.error);
        return;
      }
      setAlt("");
      setFile(null);
      setFileKey((k) => k + 1);
      toast.show({ message: "انرفعت الصورة وانضافت للمكتبة", tone: "success" });
      load({ q: "", kind: "all", page: 1 });
      setQ("");
      setKindFilter("all");
    });
  }

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <div className="adm-cnt-stack">
      <form className="adm-cnt-card adm-cnt-form" onSubmit={upload} noValidate aria-label="رفع صورة جديدة">
        <h3 className="adm-cnt-h3">ارفع صورة</h3>
        <div className="adm-cnt-upload-grid">
          <Field label="الصورة" required hint="تنضغط وتتنظف من بياناتها المخفية قبل ما ترفع">
            {(p) => <input key={fileKey} {...p} type="file" accept="image/*" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
          </Field>
          <Field label="النوع">
            {(p) => (
              <select {...p} className="select" value={uploadKind} onChange={(e) => setUploadKind(e.target.value as LibraryKind)}>
                {LIBRARY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {LIBRARY_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Field label="النص البديل" required hint="وصف قصير للصورة لمن ما تظهر له: مثلاً «دينمو بوش جديد على الطاولة»" error={uploadError}>
          {(p) => <input {...p} className="input" value={alt} maxLength={MAX_ALT} onChange={(e) => setAlt(e.target.value)} />}
        </Field>
        <div className="adm-cnt-btns">
          <button type="submit" className="btn btn-primary" disabled={uploading} aria-busy={uploading || undefined}>
            {uploading ? "جارٍ الرفع…" : "ارفع الصورة"}
          </button>
        </div>
      </form>

      <form
        className="adm-cnt-search"
        role="search"
        aria-label="بحث في الصور"
        onSubmit={(e) => {
          e.preventDefault();
          load({ q, kind: kindFilter, page: 1 });
        }}
      >
        <Field label="ابحث في النص البديل">
          {(p) => <input {...p} type="search" className="input" value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} />}
        </Field>
        <Field label="النوع">
          {(p) => (
            <select
              {...p}
              className="select"
              value={kindFilter}
              onChange={(e) => {
                const next = e.target.value as KindFilter;
                setKindFilter(next);
                load({ q, kind: next, page: 1 });
              }}
            >
              <option value="all">كل الأنواع</option>
              {LIBRARY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {LIBRARY_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <button type="submit" className="btn btn-secondary" disabled={loading}>
          ابحث
        </button>
      </form>

      <p className="adm-cnt-note" role="status" aria-live="polite">
        {loading ? "جارٍ التحميل…" : listError ?? `${data.total} صورة`}
      </p>
      {data.rows.length === 0 ? (
        <EmptyState icon="image" title={data.total === 0 && !q && kindFilter === "all" ? "المكتبة فاضية" : "ما لقينا صور بهذا البحث"}>
          {q || kindFilter !== "all" ? "جرّب كلمة ثانية أو اختر كل الأنواع." : "ارفع أول صورة من النموذج فوق، ولازم تكتب لها نصاً بديلاً."}
        </EmptyState>
      ) : (
        <ul className="adm-cnt-media-grid" aria-label="الصور" aria-busy={loading || undefined}>
          {data.rows.map((img) => (
            <ImageCard
              key={img.id}
              image={img}
              canDelete={canDelete}
              onChanged={(next) => setData((prev) => ({ ...prev, rows: prev.rows.map((r) => (r.id === next.id ? next : r)) }))}
              onDeleted={(id) => setData((prev) => ({ ...prev, total: Math.max(0, prev.total - 1), rows: prev.rows.filter((r) => r.id !== id) }))}
            />
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav className="adm-cnt-pager" aria-label="صفحات الصور">
          <button type="button" className="btn btn-secondary" disabled={data.page <= 1 || loading} onClick={() => load({ q, kind: kindFilter, page: data.page - 1 })}>
            السابقة
          </button>
          <span>
            {data.page} من {pages}
          </span>
          <button type="button" className="btn btn-secondary" disabled={data.page >= pages || loading} onClick={() => load({ q, kind: kindFilter, page: data.page + 1 })}>
            التالية
          </button>
        </nav>
      ) : null}
    </div>
  );
}
