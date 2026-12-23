/**
 * عقد المنفّذ (Executor): الطريق الوحيد لكود الموقع واللوحة إلى القاعدة. تنفيذان بنفس الواجهة:
 * - `supabase`: عميل Supabase (PostgREST وRPC) بجلسة المستخدم، أو بلا جلسة للقراءة العامة الموسومة،
 *   أو بالمفتاح السري للاستعمالات المحددة فقط (القرار 314).
 * - `local`: قاعدة Postgres داخل العملية (PGlite) بنفس ترحيلات supabase/migrations ودوالها وRLS،
 *   ويُضبط الدور ومطالبات الجلسة في كل معاملة كما يفعل PostgREST. للتطوير المحلي والاختبارات، ولنسخة
 *   على Vercel بلا متغيرات Supabase مع تنبيه «القاعدة غير مربوطة».
 *
 * المواصفات كائنات بسيطة لا سلاسل استدعاء، فيترجمها التنفيذان بالطريقة نفسها. منطق الأعمال في دوال
 * القاعدة (rpc)، والقراءات والكتابات البسيطة على الجداول تحرسها RLS.
 */
import type { DbErrorMessage, RpcArgs, RpcName, RpcReturns, TableName, Tables } from "../types";

export type DbDriver = "local" | "supabase";

export type Aal = "aal1" | "aal2";

/** من ينفّذ: زائر، أو مستخدم بجلسة (عميل أو موظف)، أو المفتاح السري */
export type Actor =
  | { role: "anon" }
  | {
      role: "authenticated";
      sub: string;
      aal?: Aal;
      /** وقت إصدار الجلسة بالثواني (iat) */
      iat?: number;
      phone?: string;
      email?: string;
      session_id?: string;
    }
  | { role: "service_role" };

export type FilterOp = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in" | "is" | "like" | "ilike" | "contains";

export interface Filter {
  column: string;
  op: FilterOp;
  /** `in`: مصفوفة. `is`: null أو true أو false. `contains`: مصفوفة أو كائن jsonb */
  value: unknown;
}

export interface OrderBy<T> {
  column: keyof T & string;
  ascending?: boolean;
  nullsFirst?: boolean;
}

export interface SelectSpec<T> {
  /** الأعمدة، والافتراضي كلها */
  columns?: readonly (keyof T & string)[];
  filters?: readonly Filter[];
  order?: readonly OrderBy<T>[];
  limit?: number;
  offset?: number;
}

/** خطأ من القاعدة بالرسالة الثابتة التي ترفعها الدوال (DbErrorMessage) ورمز SQLSTATE */
export class DbError extends Error {
  readonly code: string;
  readonly dbMessage: DbErrorMessage | string;
  readonly details: string | null;

  constructor(dbMessage: DbErrorMessage | string, code = "P0001", details: string | null = null) {
    super(dbMessage);
    this.name = "DbError";
    this.code = code;
    this.dbMessage = dbMessage;
    this.details = details;
  }
}

export interface Executor {
  readonly driver: DbDriver;
  /** من ينفّذ هذا المنفّذ — للسجل والاختبار، والصلاحية تقررها القاعدة لا هذا الحقل */
  readonly actor: Actor;

  /** دالة في القاعدة بمعاملاتها المسماة. ترجع ما ترجعه الدالة (صف، أو صفوف، أو قيمة) كما يرجعه PostgREST */
  rpc<N extends RpcName>(fn: N, args: RpcArgs<N>): Promise<RpcReturns<N>>;

  select<N extends TableName>(table: N, spec?: SelectSpec<Tables[N]>): Promise<Tables[N][]>;
  /** أول صف أو null */
  selectOne<N extends TableName>(table: N, spec?: SelectSpec<Tables[N]>): Promise<Tables[N] | null>;
  count<N extends TableName>(table: N, filters?: readonly Filter[]): Promise<number>;

  insert<N extends TableName>(table: N, rows: Partial<Tables[N]> | readonly Partial<Tables[N]>[]): Promise<Tables[N][]>;
  update<N extends TableName>(table: N, patch: Partial<Tables[N]>, filters: readonly Filter[]): Promise<Tables[N][]>;
  /** `onConflict` أعمدة القيد الفريد مفصولة بفاصلة */
  upsert<N extends TableName>(table: N, rows: readonly Partial<Tables[N]>[], onConflict: string): Promise<Tables[N][]>;
  /** يرجع عدد الصفوف المحذوفة */
  delete<N extends TableName>(table: N, filters: readonly Filter[]): Promise<number>;
}

/* مساعدات المرشحات */
export const eq = (column: string, value: unknown): Filter => ({ column, op: "eq", value });
export const neq = (column: string, value: unknown): Filter => ({ column, op: "neq", value });
export const gt = (column: string, value: unknown): Filter => ({ column, op: "gt", value });
export const gte = (column: string, value: unknown): Filter => ({ column, op: "gte", value });
export const lt = (column: string, value: unknown): Filter => ({ column, op: "lt", value });
export const lte = (column: string, value: unknown): Filter => ({ column, op: "lte", value });
export const inList = (column: string, values: readonly unknown[]): Filter => ({ column, op: "in", value: values });
export const isNull = (column: string): Filter => ({ column, op: "is", value: null });
export const ilike = (column: string, pattern: string): Filter => ({ column, op: "ilike", value: pattern });
export const contains = (column: string, value: unknown): Filter => ({ column, op: "contains", value });
