"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, useTransition, type ComponentProps } from "react";
import { listLibraryAction, uploadLibraryImageAction } from "@/lib/actions/admin/media";
import type { LibraryImage } from "@/lib/db/admin/media";
import { MediaError, prepareImage } from "@/lib/media";
import { mediaPath } from "@/lib/media/public-rule";
import { extensionFor, MEDIA_MESSAGES } from "@/lib/media/types";
import { MAX_ALT } from "@/lib/validation/admin/content";
import { Dialog } from "../kit/Dialog";
import { Field, type FieldControlProps } from "../kit/Field";

/**
 * حقل صورة الكتالوج: القيمة نص حر («/media/<معرّف>» لصورة من المكتبة، أو مسار أو رابط https). الاختيار من
 * مكتبة الصور (بحث في النص البديل) أو برفع صورة جديدة بنص بديل إلزامي، والحاوية catalog خاصة فتُعرض
 * الصورة للعموم من /media/<معرّف> (src/app/media). يُنظَّف الملف في المتصفح قبل الرفع كما في مكتبة المحتوى.
 */
export function ImageField({
  controlProps,
  value,
  onChange,
  disabled,
  placeholder,
  max,
}: {
  controlProps: FieldControlProps;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  max?: number;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="adm-imgf">
      <div className="adm-imgf-row">
        {value ? (
          <Image className="adm-imgf-thumb" src={value} alt="" width={64} height={64} unoptimized />
        ) : (
          <span className="adm-imgf-thumb is-empty" aria-hidden="true" />
        )}
        <input
          {...(controlProps as ComponentProps<"input">)}
          className="input"
          type="text"
          dir="ltr"
          autoComplete="off"
          maxLength={max}
          placeholder={placeholder}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {disabled ? null : (
        <div className="adm-imgf-actions">
          <button ref={trigger} type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
            اختر من مكتبة الصور أو ارفع صورة
          </button>
          {value ? (
            <button type="button" className="btn btn-ghost" onClick={() => onChange("")}>
              أزل الصورة
            </button>
          ) : null}
        </div>
      )}
      <ImagePickerDialog
        open={open}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
        onPick={(id) => {
          onChange(mediaPath(id));
          setOpen(false);
          trigger.current?.focus();
        }}
      />
    </div>
  );
}

function ImagePickerDialog({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (id: string) => void }) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="adm-imgp-title">
      <ImagePicker onClose={onClose} onPick={onPick} />
    </Dialog>
  );
}

function ImagePicker({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [q, setQ] = useState("");
  const [images, setImages] = useState<LibraryImage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();

  function load(query: string) {
    startSearch(async () => {
      const res = await listLibraryAction({ q: query, kind: "all", page: 1 });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setImages(res.page.rows);
    });
  }
  // أول فتح: أحدث الصور
  useEffect(() => {
    let live = true;
    listLibraryAction({ q: "", kind: "all", page: 1 }).then((res) => {
      if (!live) return;
      if (res.ok) setImages(res.page.rows);
      else setError(res.error);
    });
    return () => {
      live = false;
    };
  }, []);

  function upload(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);
    if (!file) {
      setUploadError(MEDIA_MESSAGES.empty);
      return;
    }
    if (alt.trim() === "") {
      setUploadError("اكتب النص البديل للصورة: يقرؤه قارئ الشاشة ويظهر لو ما انفتحت الصورة");
      return;
    }
    const chosen = file;
    startUpload(async () => {
      let form: FormData;
      try {
        const out = await prepareImage(chosen);
        form = new FormData();
        form.set("file", out.blob, `image.${extensionFor(out.type)}`);
      } catch (err) {
        setUploadError(err instanceof MediaError ? err.message : MEDIA_MESSAGES.decode);
        return;
      }
      form.set("kind", "catalog");
      form.set("alt", alt.trim());
      const res = await uploadLibraryImageAction(form);
      if (!res.ok) {
        setUploadError(res.error);
        return;
      }
      onPick(res.id);
    });
  }

  return (
    <div className="adm-imgp">
      <h2 id="adm-imgp-title" className="adm-imgp-title">
        صورة من المكتبة أو جديدة
      </h2>
      <form
        className="adm-imgp-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          load(q.trim());
        }}
      >
        <label className="visually-hidden" htmlFor={`${baseId}-q`}>
          ابحث في النص البديل
        </label>
        <input id={`${baseId}-q`} className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في النص البديل" data-autofocus />
        <button type="submit" className="btn btn-secondary" disabled={searching}>
          ابحث
        </button>
      </form>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="adm-imgp-grid" aria-busy={searching}>
        {images === null ? <p className="hint">جارٍ التحميل…</p> : null}
        {images?.length === 0 ? <p className="hint">ما لقيت صورة بهذا البحث. ارفع صورة جديدة من الأسفل.</p> : null}
        {images?.map((img) => (
          <button key={img.id} type="button" className="adm-imgp-item" onClick={() => onPick(img.id)}>
            {img.url ? (
              <Image src={img.url} alt="" width={96} height={96} unoptimized />
            ) : (
              <span className="adm-imgf-thumb is-empty" aria-hidden="true" />
            )}
            <span>{img.alt || "بلا نص بديل"}</span>
          </button>
        ))}
      </div>
      <form className="adm-imgp-upload" onSubmit={upload} noValidate aria-label="رفع صورة جديدة">
        <Field label="صورة جديدة" hint="تُنظَّف من بيانات الموقع المخفية وتُصغَّر قبل الرفع">
          {(p) => <input {...p} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
        </Field>
        <Field label="النص البديل" required hint="وصف قصير لما في الصورة">
          {(p) => <input {...p} className="input" type="text" maxLength={MAX_ALT} value={alt} onChange={(e) => setAlt(e.target.value)} />}
        </Field>
        {uploadError ? (
          <p className="form-error" role="alert">
            {uploadError}
          </p>
        ) : null}
        <div className="adm-cat-actions">
          <button type="submit" className="btn btn-primary" disabled={uploading}>
            {uploading ? "جارٍ الرفع…" : "ارفع الصورة واستعملها"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إغلاق بلا اختيار
          </button>
        </div>
      </form>
    </div>
  );
}
