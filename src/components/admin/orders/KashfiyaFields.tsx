"use client";

import { useState } from "react";
import { ALIGNMENT_ANGLE_NAMES, WHEEL_NAMES } from "@/lib/certificate-schema";
import {
  anglesOf,
  outOfRange,
  WHEELS,
  type AngleFields,
  type AngleKey,
  type KashfiyaForm,
} from "@/lib/admin/orders/kashfiya";
import { uploadMedia } from "@/lib/media";
import type { KashfiyaConfig } from "./types";

/**
 * نموذج الكشفية بجزأيها حسب خدمات الطلب (القرار 12): قراءات الكهرباء قبل وبعد، وزوايا الميزان لكل عجلة
 * بالمدى المسموح، وصورتا قبل وبعد. الأرقام لاتينية (تُقبل العربية وتُحوَّل عند الحفظ).
 */
export function KashfiyaFields({
  form,
  onChange,
  config,
  errors,
}: {
  form: KashfiyaForm;
  onChange: (next: KashfiyaForm) => void;
  config: KashfiyaConfig;
  errors: Record<string, string>;
}) {
  const [busy, setBusy] = useState<"before" | "after" | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  function setElectrical(
    index: number,
    patch: Partial<KashfiyaForm["electrical"][number]>,
  ) {
    onChange({
      ...form,
      electrical: form.electrical.map((r, i) =>
        i === index ? { ...r, ...patch } : r,
      ),
    });
  }
  function setAngle(
    wheel: (typeof WHEELS)[number],
    key: AngleKey,
    patch: Partial<AngleFields>,
  ) {
    onChange({
      ...form,
      alignment: {
        ...form.alignment,
        [wheel]: {
          ...form.alignment[wheel],
          [key]: { ...form.alignment[wheel][key], ...patch },
        },
      },
    });
  }
  async function upload(which: "before" | "after", file: File | undefined) {
    if (!file) return;
    setBusy(which);
    setPhotoError(null);
    const result = await uploadMedia(file, {
      kind: "document_photo",
      alt:
        which === "before"
          ? "صورة السيارة قبل الشغل"
          : "صورة السيارة بعد الشغل",
    });
    setBusy(null);
    if (!result.ok) {
      setPhotoError(result.error);
      return;
    }
    onChange({ ...form, photos: { ...form.photos, [which]: result.id } });
  }

  return (
    <div className="adm-ord-kashf">
      {config.electrical ? (
        <fieldset className="adm-ord-fieldset">
          <legend className="label">قراءات الكهرباء (قبل وبعد)</legend>
          <div className="adm-ord-kgrid">
            {form.electrical.map((row, i) => (
              <div key={i} className="adm-ord-krow">
                <span className="adm-ord-klabel">{row.label}</span>
                <input
                  className="input"
                  aria-label={`${row.label} قبل`}
                  placeholder="قبل"
                  value={row.before}
                  maxLength={120}
                  onChange={(e) => setElectrical(i, { before: e.target.value })}
                />
                <input
                  className="input"
                  aria-label={`${row.label} بعد`}
                  placeholder="بعد"
                  value={row.after}
                  maxLength={120}
                  onChange={(e) => setElectrical(i, { after: e.target.value })}
                />
              </div>
            ))}
          </div>
        </fieldset>
      ) : null}

      {config.alignment ? (
        <fieldset className="adm-ord-fieldset">
          <legend className="label">
            زوايا الميزان بالدرجات (قبل وبعد والمدى المسموح)
          </legend>
          {WHEELS.map((wheel) => (
            <div key={wheel} className="adm-ord-wheel">
              <p className="adm-ord-wheel-name">{WHEEL_NAMES[wheel]}</p>
              {errors[`alignment.${wheel}`] ? (
                <p className="form-error">{errors[`alignment.${wheel}`]}</p>
              ) : null}
              {anglesOf(wheel).map((key) => {
                const f = form.alignment[wheel][key];
                const err = errors[`alignment.${wheel}.${key}`];
                return (
                  <div key={key} className="adm-ord-arow">
                    <span className="adm-ord-klabel">
                      {ALIGNMENT_ANGLE_NAMES[key]}
                    </span>
                    {(["before", "after", "min", "max"] as const).map(
                      (field) => (
                        <input
                          key={field}
                          className={`input t-data${field === "before" || field === "after" ? (outOfRange(f, field) ? " is-out" : "") : ""}`}
                          dir="ltr"
                          inputMode="decimal"
                          aria-label={`${WHEEL_NAMES[wheel]} ${ALIGNMENT_ANGLE_NAMES[key]} ${{ before: "قبل", after: "بعد", min: "الأدنى", max: "الأعلى" }[field]}`}
                          placeholder={
                            {
                              before: "قبل",
                              after: "بعد",
                              min: "أدنى",
                              max: "أعلى",
                            }[field]
                          }
                          value={f[field]}
                          onChange={(e) =>
                            setAngle(wheel, key, { [field]: e.target.value })
                          }
                        />
                      ),
                    )}
                    {err ? (
                      <p className="form-error adm-ord-aerr">{err}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))}
        </fieldset>
      ) : null}

      <fieldset className="adm-ord-fieldset">
        <legend className="label">صور قبل وبعد</legend>
        <div className="adm-ord-photos">
          {(["before", "after"] as const).map((which) => (
            <label key={which} className="adm-ord-photo">
              <span>{which === "before" ? "صورة قبل" : "صورة بعد"}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void upload(which, e.target.files?.[0])}
                disabled={busy !== null}
              />
              <span className="hint">
                {busy === which
                  ? "جارٍ الرفع…"
                  : form.photos[which]
                    ? "تم الرفع"
                    : "اختياري"}
              </span>
            </label>
          ))}
        </div>
        {photoError ? (
          <p className="form-error" role="alert">
            {photoError}
          </p>
        ) : null}
      </fieldset>
    </div>
  );
}
