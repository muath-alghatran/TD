"use client";

import { useEffect, useState } from "react";
import { myHomeRequests, type HomeRequests } from "@/lib/actions/requests";
import { AUTH_HINT_COOKIE } from "@/lib/db/auth/constants";
import { setOrdersHint } from "./orders-hint";

/**
 * طلبات العميل للرئيسية (بطاقة الطلب النشط و«طلباتي»): الرئيسية صفحة ثابتة لا تعرف العميل، فتُقرأ من
 * الخادم بعد الترطيب بنداء واحد تتشاركه البطاقتان، وللداخل فقط (علامة td-auth) فلا يدفع الزائر نداءً.
 * الحالة قبل القراءة وللزائر null، وحين تصل الحقيقة تتبعها علامة «طلباتي» على الصفحة.
 */
let pending: Promise<HomeRequests | null> | null = null;

function hasAuthHint(): boolean {
  return new RegExp(`(?:^|; )${AUTH_HINT_COOKIE}=1(?:;|$)`).test(document.cookie);
}

export function useHomeRequests(): HomeRequests | null {
  const [data, setData] = useState<HomeRequests | null>(null);
  useEffect(() => {
    if (!hasAuthHint()) {
      setOrdersHint(false);
      return;
    }
    let alive = true;
    pending ??= myHomeRequests().finally(() => {
      // يُعاد الطلب في الزيارة التالية للرئيسية (طلب جديد أو تغيّرت حالته)
      setTimeout(() => {
        pending = null;
      }, 0);
    });
    void pending.then((result) => {
      if (!alive) return;
      setData(result);
      setOrdersHint(result !== null && result.total > 0);
    });
    return () => {
      alive = false;
    };
  }, []);
  return data;
}
