/**
 * شكل بيانات الكشفية — تقرير فحص الكهرباء بقراءات قبل وبعد، ومعه جدول القطع المركبة والضمان.
 * مدخل القالب الوحيد CertificateDocument: النموذج يمرر بيانات ثابتة من certificate-sample.ts،
 * والكشفية الحقيقية لاحقاً تمرر بيانات الطلب من القاعدة للقالب نفسه.
 */

export interface InstalledPart {
  name: string;
  /** «وكالة» أو «درجة أولى»، أو null لما لا جودة له (المفاتيح) */
  grade: string | null;
  qty: number;
}

/** قراءة من الفحص قبل الشغل وبعده — القيمة كما تُكتب (أرقام النظام لاتينية) */
export interface KashfiyaReading {
  label: string;
  before: string;
  after: string;
}

export interface CertificateData {
  number: string;
  /** ISO */
  issuedAt: string;
  /** نموذج توضيحي: لافتة وعلامة مائية، وكل القيم «قيم مثال» */
  sample: boolean;
  vehicle: {
    make: string;
    model: string;
    year: number;
    generationCode: string;
    /** كاملاً في الكشفية الحقيقية — ومموّهاً في النموذج */
    vin: string;
    vinIsExample: boolean;
  };
  /** جدول القطع المركبة */
  parts: InstalledPart[];
  /** الكشفية: القراءات قبل وبعد */
  readings: KashfiyaReading[];
  /** null حين لا ضمان — يُخفى القسم ولا تُخترع مدة */
  warranty: {
    covers: string;
    term: string;
    status: string;
  } | null;
  /** رابط صفحة التحقق في رمز QR */
  verifyUrl: string;
}
