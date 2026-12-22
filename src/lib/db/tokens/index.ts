import "server-only";
/**
 * صفحات الرمز العامة (برومت v3.0 §4.5): الفاتورة والتقييم تُقرآن بدوال RPC المسموحة للزائر، ترجع حقول
 * المستند فقط. بلا تخزين مؤقت (publicExecutor بلا وسوم)، فالفاتورة المسحوبة أو التقييم المستخدم يظهران فوراً.
 * وثيقة الصيانة (token_document) تقرؤها getMaintenanceDocument في src/lib/data/documents.ts.
 */
import { publicExecutor } from "@/lib/db/exec";
import type { ReviewInput, TokenInvoice, TokenReview } from "@/lib/db/types";

export function tokenInvoice(token: string): Promise<TokenInvoice | null> {
  return publicExecutor().rpc("token_invoice", { p_token: token });
}

export function tokenReview(token: string): Promise<TokenReview | null> {
  return publicExecutor().rpc("token_review", { p_token: token });
}

/** التقييم لمرة واحدة: المحاولة الثانية ترفعها القاعدة review_unavailable */
export async function submitReviewByToken(token: string, review: ReviewInput): Promise<void> {
  await publicExecutor().rpc("submit_review", { p_token: token, p_review: review });
}
