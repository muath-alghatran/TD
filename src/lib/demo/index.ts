/**
 * العرض التجريبي — مخزن على localStorage يحاكي قاعدة البيانات على نفس الجهاز فقط، وعليه
 * شريط «عرض تجريبي» في كل شاشة تستعمله. يُستبدل لاحقاً بـ Supabase بنفس أسماء الواجهة:
 * createRequest · listRequests · updateRequest · setPrice.
 */
export * from "./auth";
export * from "./documents";
export * from "./prices";
export * from "./requests";
export * from "./samples";
export * from "./stages";
export { DEMO_KEYS } from "./storage";
export type * from "./types";
