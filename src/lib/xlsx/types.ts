/** قيمة خانة في ورقة: نص أو رقم أو منطقي، وnull للفارغة */
export type XlsxCell = string | number | boolean | null;

export interface XlsxSheetInput {
  name: string;
  /** الصف الأول ترويسة */
  rows: readonly (readonly XlsxCell[])[];
  /** عرض الأعمدة بعدد الحروف (اختياري) */
  widths?: readonly number[];
  /** ورقة من اليمين لليسار. الافتراضي نعم */
  rtl?: boolean;
  /** تثبيت الصف الأول. الافتراضي نعم */
  freezeHeader?: boolean;
}

export interface XlsxSheet {
  name: string;
  /** فهرس الصف = رقم صفه في Excel ناقص 1، والصف الفارغ []. الخانة الفارغة null */
  rows: XlsxCell[][];
}

export interface XlsxWorkbook {
  sheets: XlsxSheet[];
}
