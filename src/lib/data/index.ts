import "server-only";
/**
 * طبقة القراءة الوحيدة للصفحات (في الخادم): كل محتوى قابل للتعديل في القاعدة، والصفحات تقرأه من هنا
 * فقط بنفس الأسماء والتواقيع، وجسم كل دالة من src/lib/db/content (Supabase بتخزين موسوم، أو القاعدة
 * المحلية، أو البذرة من src/data وقت البناء وعند خطأ Supabase).
 *
 * مكوّنات العميل لا تستورد من هنا: الأنواع والثوابت والدوال الصافية في الملفات بلا «.server»
 * (messages وkeys وparts وservices وtasfiya وvehicles وwarranty وtags)، وقراءتها في «<الملف>.server.ts».
 */
export * from "./booking";
export * from "./documents";
export * from "./faq";
export * from "./grades";
export * from "./keys";
export * from "./keys.server";
export * from "./messages";
export * from "./messages.server";
export * from "./parts";
export * from "./parts.server";
export * from "./policies";
export * from "./prices";
export * from "./services";
export * from "./services.server";
export * from "./settings";
export * from "./shipping";
export * from "./site";
export * from "./symptoms";
export * from "./tags";
export * from "./tasfiya";
export * from "./tasfiya.server";
export * from "./vehicles";
export * from "./vehicles.server";
export * from "./warranty";
export * from "./warranty.server";
export { READERS } from "./define";
