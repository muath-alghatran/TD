/**
 * الدخول التجريبي برقم الجوال: الرقم 05xxxxxxxx والاسم، ثم كود التحقق. في العرض التجريبي
 * الكود 0000 ومكتوب في الشريط، ولا يُرسل شيء. لاحقاً: كود واتساب حقيقي عبر Supabase.
 */
import { DEMO_KEYS, readJson, writeJson } from "./storage";
import type { DemoRole, DemoUser } from "./types";

export const DEMO_CODE = "0000";

/** يوحّد ما يكتبه العميل: أرقام عربية، ومسافات، و+966 أو 966 في أوله */
export function normalizePhone(input: string): string {
  const digits = input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
  if (digits.startsWith("9665") && digits.length === 12) return `0${digits.slice(3)}`;
  if (digits.startsWith("5") && digits.length === 9) return `0${digits}`;
  return digits;
}

export function isValidPhone(phone: string): boolean {
  return /^05\d{8}$/.test(phone);
}

/** 05xxxxxxxx ← 9665xxxxxxxx لروابط wa.me */
export function phoneToWhatsApp(phone: string): string {
  return `966${phone.replace(/^0/, "")}`;
}

export function isValidName(name: string): boolean {
  return name.trim().length >= 2;
}

export function readUser(): DemoUser | null {
  const user = readJson<DemoUser | null>(DEMO_KEYS.user, null);
  return user && typeof user.phone === "string" && typeof user.name === "string" ? user : null;
}

/** الكود صحيح؟ (أرقام عربية أو لاتينية) — يُفحص قبل حفظ الدخول لتظهر حالة النجاح أولاً */
export function isValidCode(code: string): boolean {
  return code.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim() === DEMO_CODE;
}

/** يتحقق من الكود ويحفظ الدخول. false = الكود غلط */
export async function signIn(input: { name: string; phone: string; code: string }): Promise<DemoUser | null> {
  const phone = normalizePhone(input.phone);
  if (!isValidPhone(phone) || !isValidName(input.name)) return null;
  if (!isValidCode(input.code)) return null;
  const user: DemoUser = { name: input.name.trim(), phone, signed_in_at: new Date().toISOString() };
  writeJson(DEMO_KEYS.user, user);
  return user;
}

export async function signOut(): Promise<void> {
  writeJson(DEMO_KEYS.user, null);
}

export function readRole(): DemoRole {
  const role = readJson<DemoRole | null>(DEMO_KEYS.role, null);
  return role === "manager" ? "manager" : "supervisor";
}

export async function setRole(role: DemoRole): Promise<void> {
  writeJson(DEMO_KEYS.role, role);
}
