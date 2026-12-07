/**
 * طبقة القراءة الوحيدة للصفحات: كل محتوى قابل للتعديل في src/data/، والصفحات تقرأه من هنا
 * فقط. شكل الصفوف = جداول Supabase القادمة، فيتغير مصدرها لاحقاً بلا تغيير في الصفحات.
 */
export * from "./booking";
export * from "./documents";
export * from "./faq";
export * from "./grades";
export * from "./keys";
export * from "./messages";
export * from "./parts";
export * from "./services";
export * from "./site";
export * from "./symptoms";
export * from "./tags";
export * from "./tasfiya";
export * from "./vehicles";
export * from "./warranty";
export { READERS } from "./define";
