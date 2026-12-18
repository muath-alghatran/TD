import "server-only";
import { readTable } from "@/lib/db/content";
import { eq } from "@/lib/db/exec/types";
import type { PoliciesRow } from "@/lib/db/types";
import { defineReader } from "./define";
import { TAGS } from "./tags";

/** السياسة كما يعرضها الموقع: بلا نص = صفحتها الحالية بعلامة «مسودة» حتى يكتب المالك نصها ويعتمده */
export type PolicyRow = Pick<PoliciesRow, "slug" | "title" | "body" | "status" | "version" | "approved_at">;

const POLICY_COLUMNS = ["slug", "title", "body", "status", "version", "approved_at"] as const;

export const listPolicies = defineReader("listPolicies", TAGS.policies, async (): Promise<PolicyRow[]> =>
  (await readTable("policies", { columns: POLICY_COLUMNS, order: [{ column: "slug" }] })) as PolicyRow[],
);

export const getPolicy = defineReader("getPolicy", TAGS.policies, async (slug: string): Promise<PolicyRow | null> => {
  const [row] = await readTable("policies", { columns: POLICY_COLUMNS, filters: [eq("slug", slug)], limit: 1 });
  return (row as PolicyRow | undefined) ?? null;
});
