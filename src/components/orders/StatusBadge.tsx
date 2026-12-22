import type { RequestStage } from "@/lib/domain/types";
import { CUSTOMER_STAGE_TEXT, isActiveStage } from "./model";

/**
 * شارة حالة الطلب (docs/brief-v1.2.md §4.3): الطلب القائم بنقطة --live تنبض، والمنتهي أو الملغي
 * بنقطة ثابتة محايدة.
 */
export function StatusBadge({ stage }: { stage: RequestStage }) {
  const live = isActiveStage(stage);
  return (
    <span className={`live-badge${live ? "" : " is-still"}${stage === "cancelled" ? " is-off" : ""}`}>
      <span className="live-dot" aria-hidden="true" />
      {CUSTOMER_STAGE_TEXT[stage]}
    </span>
  );
}
