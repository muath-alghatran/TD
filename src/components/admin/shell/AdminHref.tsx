"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { ADMIN_PREFIX, joinAdminHref, type AdminBase } from "./href";

const AdminBaseContext = createContext<AdminBase>(ADMIN_PREFIX);

/** البادئة من الخادم ((panel)/layout.tsx يقرأ السطح ويمررها عبر AdminShell) */
export function AdminHrefProvider({ base, children }: { base: AdminBase; children: ReactNode }) {
  return <AdminBaseContext.Provider value={base}>{children}</AdminBaseContext.Provider>;
}

export function useAdminBase(): AdminBase {
  return useContext(AdminBaseContext);
}

/**
 * روابط اللوحة في مكونات العميل:
 *   const href = useAdminHref();  <Link href={href("/orders")}>
 * «/admin/orders» على سطح الموقع ومحلياً، و«/orders» على سطح اللوحة (src/components/admin/shell/href.ts).
 */
export function useAdminHref(): (path: string) => string {
  const base = useAdminBase();
  return useCallback((path: string) => joinAdminHref(base, path), [base]);
}
