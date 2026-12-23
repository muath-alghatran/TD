"use client";

import { useId } from "react";

export interface AddressForm {
  recipient_name: string;
  recipient_phone: string;
  district: string;
  short_address: string;
  street: string;
  building_number: string;
  additional_number: string;
  postal_code: string;
  notes: string;
}

export const EMPTY_ADDRESS: AddressForm = {
  recipient_name: "",
  recipient_phone: "",
  district: "",
  short_address: "",
  street: "",
  building_number: "",
  additional_number: "",
  postal_code: "",
  notes: "",
};

type Errors = Readonly<Record<string, string | undefined>>;

function Field({
  id,
  label,
  error,
  hint,
  optional,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="form-block co-field">
      <label className="label" htmlFor={id}>
        {label}
        {optional && <span className="co-opt"> (اختياري)</span>}
      </label>
      {children}
      {hint && !error && (
        <p className="hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="form-error" id={`${id}-err`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * عنوان التوصيل: المستلم وجواله والحي والعنوان المختصر (4 حروف و4 أرقام، يُطبَّع عند الكتابة)، والباقي
 * اختياري. الأخطاء تظهر تحت حقولها بعد المحاولة الأولى للإرسال.
 */
export function AddressFields({ value, onChange, errors }: { value: AddressForm; onChange: (next: AddressForm) => void; errors: Errors }) {
  const uid = useId();
  const set = (key: keyof AddressForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [key]: e.target.value });
  const idOf = (key: string) => `${uid}-${key}`;
  const props = (key: keyof AddressForm) => ({
    id: idOf(key),
    value: value[key],
    onChange: set(key),
    "aria-invalid": errors[`address.${key}`] ? true : undefined,
    "aria-describedby": errors[`address.${key}`] ? `${idOf(key)}-err` : undefined,
  });
  return (
    <div className="co-address">
      <Field id={idOf("recipient_name")} label="اسم المستلم" error={errors["address.recipient_name"]}>
        <input className="input" {...props("recipient_name")} autoComplete="name" maxLength={60} />
      </Field>
      <Field id={idOf("recipient_phone")} label="جوال المستلم" error={errors["address.recipient_phone"]} hint="05 ثم 8 أرقام، ويوصله اتصال شركة الشحن عليه">
        <input className="input" {...props("recipient_phone")} type="tel" inputMode="tel" dir="ltr" autoComplete="tel-national" maxLength={20} placeholder="05XXXXXXXX" />
      </Field>
      <Field id={idOf("district")} label="الحي" error={errors["address.district"]}>
        <input className="input" {...props("district")} autoComplete="address-level3" maxLength={80} />
      </Field>
      <Field
        id={idOf("short_address")}
        label="العنوان المختصر"
        error={errors["address.short_address"]}
        hint="4 حروف إنجليزية ثم 4 أرقام، مثل RRRD2929 (من تطبيق العنوان الوطني)"
      >
        <input className="input vin" {...props("short_address")} autoCapitalize="characters" autoComplete="off" maxLength={12} placeholder="RRRD2929" />
      </Field>
      <Field id={idOf("street")} label="الشارع" optional error={errors["address.street"]}>
        <input className="input" {...props("street")} autoComplete="address-line1" maxLength={100} />
      </Field>
      <div className="co-grid">
        <Field id={idOf("building_number")} label="رقم المبنى" optional error={errors["address.building_number"]}>
          <input className="input" {...props("building_number")} inputMode="numeric" dir="ltr" maxLength={6} />
        </Field>
        <Field id={idOf("additional_number")} label="الرقم الإضافي" optional error={errors["address.additional_number"]}>
          <input className="input" {...props("additional_number")} inputMode="numeric" dir="ltr" maxLength={6} />
        </Field>
        <Field id={idOf("postal_code")} label="الرمز البريدي" optional error={errors["address.postal_code"]}>
          <input className="input" {...props("postal_code")} inputMode="numeric" dir="ltr" maxLength={5} autoComplete="postal-code" />
        </Field>
      </div>
      <Field id={idOf("notes")} label="وصف يساعد المندوب" optional error={errors["address.notes"]}>
        <textarea className="textarea" {...props("notes")} maxLength={300} rows={2} />
      </Field>
    </div>
  );
}
