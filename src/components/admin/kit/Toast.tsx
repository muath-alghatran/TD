"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminIcon } from "./AdminIcon";

export interface ToastOptions {
  /** الفعل نفسه بصيغة تم: «انحفظ العرض»، «اعتُمد الطلب TD-00042» */
  message: string;
  tone?: "default" | "success" | "error";
  /** «تراجع» حيث يمكن: يُنفَّذ ثم يختفي الإشعار */
  undo?: { label?: string; onUndo: () => void | Promise<void> };
  /** بالمللي ثانية (الافتراضي 5 ثوانٍ، و8 مع «تراجع») */
  duration?: number;
}

interface ToastItem extends Required<Pick<ToastOptions, "message" | "tone" | "duration">> {
  id: number;
  undo?: ToastOptions["undo"];
}

export interface ToastApi {
  show: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const NOOP: ToastApi = { show: () => 0, dismiss: () => {} };
const ToastContext = createContext<ToastApi | null>(null);

/**
 * إشعار قصير بعد إجراء، ومعه «تراجع» حيث يمكن (برومت v3.0 §5.1). ToastProvider في هيكل اللوحة،
 * والصفحات تستعمل:
 *   const toast = useToast();
 *   toast.show({ message: "انحذف العرض «قطع جديدة»", undo: { onUndo: () => restore(view) } });
 * منطقة واحدة aria-live="polite" تعلن كل إشعار، وتتوقف المهلة والمؤشر فوقه أو التركيز داخله. الخطأ
 * الذي يحتاج تصحيحاً يظهر بجانب الحقل في النموذج، لا هنا وحده.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const api = useMemo<ToastApi>(
    () => ({
      show(options) {
        nextId.current += 1;
        const id = nextId.current;
        const item: ToastItem = {
          id,
          message: options.message,
          tone: options.tone ?? "default",
          duration: options.duration ?? (options.undo ? 8000 : 5000),
          undo: options.undo,
        };
        setItems((list) => [...list.slice(-2), item]);
        return id;
      },
      dismiss(id) {
        setItems((list) => list.filter((t) => t.id !== id));
      },
    }),
    [],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="adm-toasts" aria-live="polite" aria-relevant="additions text">
        {items.map((item) => (
          <ToastView key={item.id} item={item} dismiss={api.dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** خارج هيكل اللوحة يرجع واجهة لا تفعل شيئاً، فلا ينكسر مكوّن مستعمل في مكان آخر */
export function useToast(): ToastApi {
  return useContext(ToastContext) ?? NOOP;
}

function ToastView({ item, dismiss }: { item: ToastItem; dismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const { id, duration } = item;
  const onDone = () => dismiss(id);

  useEffect(() => {
    if (paused || undoing) return;
    const timer = window.setTimeout(() => dismiss(id), duration);
    return () => window.clearTimeout(timer);
  }, [paused, undoing, duration, id, dismiss]);

  const icon = item.tone === "error" ? "alertTriangle" : item.tone === "success" ? "circleCheck" : "info";

  return (
    <div
      className={`adm-toast is-${item.tone}`}
      role={item.tone === "error" ? "alert" : "status"}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <AdminIcon name={icon} size={18} strokeWidth={1.75} className="adm-toast-ic" />
      <p className="adm-toast-msg">{item.message}</p>
      {item.undo ? (
        <button
          type="button"
          className="btn btn-ghost adm-toast-undo"
          disabled={undoing}
          onClick={async () => {
            setUndoing(true);
            try {
              await item.undo?.onUndo();
            } finally {
              onDone();
            }
          }}
        >
          <AdminIcon name="rotateCcw" size={16} />
          {item.undo.label ?? "تراجع"}
        </button>
      ) : null}
      <button type="button" className="icon-btn adm-toast-x" aria-label="أخفِ الإشعار" onClick={onDone}>
        <AdminIcon name="x" size={16} />
      </button>
    </div>
  );
}
