/**
 * بيانات نموذج الكشفية التوضيحي — ثابتة، بلا قاعدة بيانات ولا إصدار حقيقي. كل ما فيها موسوم
 * بأنه مثال: رقم هيكل مموّه، والقراءات «قيم مثال»، والضمان «حسب القطعة وجودتها» لأن المدد
 * تأتي من جدول الضمان لكل قطعة.
 */
import type { CertificateData } from "./certificate-schema";

/** النطاق العام للموقع — يُضبط بـ NEXT_PUBLIC_SITE_URL حين يُربط نطاق حقيقي */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://td-xi-six.vercel.app").replace(/\/$/, "");

export const SAMPLE_PDF_PATH = "/samples/td-certificate-sample.pdf";

export const SAMPLE_CERTIFICATE: CertificateData = {
  number: "TD-K-SAMPLE",
  issuedAt: "2026-11-27",
  sample: true,
  vehicle: {
    make: "هوندا",
    model: "أكورد",
    year: 2015,
    generationCode: "CR",
    vin: "1HGCR2F3•••••••••",
    vinIsExample: true,
  },
  parts: [
    { name: "دينمو", grade: "وكالة", qty: 1 },
    { name: "مفتاحين بصمة مع البرمجة", grade: null, qty: 2 },
  ],
  readings: [
    { label: "صحة البطارية", before: "71%", after: "71%" },
    { label: "جهد الشحن والمكينة شغالة", before: "12.6 V", after: "14.2 V" },
    { label: "فحص السلف (جهد التشغيل)", before: "10.1 V", after: "10.4 V" },
    { label: "الحساسات", before: "حساس الهواء خارج المدى", after: "كلها ضمن المدى" },
    { label: "الأعطال المقروءة", before: "P0562، P0101", after: "لا يوجد" },
    { label: "الأعطال الممسوحة", before: "—", after: "2" },
  ],
  warranty: {
    covers: "القطع والتركيب",
    term: "حسب القطعة وجودتها",
    status: "ساري",
  },
  verifyUrl: `${SITE_URL}/verify/sample`,
};
