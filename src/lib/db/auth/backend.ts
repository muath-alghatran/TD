import "server-only";
/**
 * خلفية الدخول حسب المشغّل (src/lib/db/driver.ts): Supabase Auth، أو القاعدة المحلية. تُحمَّل عند
 * الحاجة فقط، فلا يدخل PGlite نسخة Supabase ولا عميل Supabase النسخة المحلية.
 */
import { dbDriver } from "../driver";
import type { PhoneAuthBackend } from "./customer-flow";
import type { StaffAuthBackend } from "./staff-flow";

export async function phoneAuthBackend(): Promise<PhoneAuthBackend> {
  if (dbDriver() === "supabase") return (await import("./supabase-backend")).supabasePhoneBackend();
  return (await import("./local-backend")).localPhoneBackend();
}

export async function staffAuthBackend(): Promise<StaffAuthBackend> {
  if (dbDriver() === "supabase") return (await import("./supabase-backend")).supabaseStaffBackend();
  return (await import("./local-backend")).localStaffBackend();
}
