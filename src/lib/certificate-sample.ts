/**
 * وثيقة الصيانة التوضيحية (المثال) — صف ثابت في src/data/maintenance-documents.ts، بلا قاعدة بيانات ولا
 * إصدار حقيقي. كل ما فيها موسوم بأنه مثال: رقم هيكل مموّه، والقراءات والزوايا «قيم مثال»، ومدد
 * الضمان غير محددة حتى يعبّيها المالك في جدول الضمان.
 */
import { MAINTENANCE_DOCUMENTS } from "@/data/maintenance-documents";
import type { CertificateData } from "./certificate-schema";
import { SAMPLE_DOCUMENT_TOKEN, SITE_URL, documentView } from "./data/documents";

export { SITE_URL };

export const SAMPLE_PDF_PATH = "/samples/td-certificate-sample.pdf";

const SAMPLE_ROW = MAINTENANCE_DOCUMENTS.find((d) => d.token === SAMPLE_DOCUMENT_TOKEN)!;

/** تاريخ الإصدار نفسه يحسب حالة الضمان، فالنموذج ثابت لا يتغير مع الأيام */
export const SAMPLE_CERTIFICATE: CertificateData = documentView(SAMPLE_ROW, SAMPLE_ROW.issued_at);
