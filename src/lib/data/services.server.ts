import "server-only";
import type { ServiceRow } from "@/data/services";
import { readTable } from "@/lib/db/content";
import { eq } from "@/lib/db/exec/types";
import { defineReader } from "./define";
import { TAGS } from "./tags";

const SERVICE_COLUMNS = ["slug", "specialty", "name", "hint", "icon", "sort", "published"] as const satisfies readonly (keyof ServiceRow)[];

/** خدمات الحجز المنشورة بترتيبها: الميزان ثم الكهرباء */
export const listServices = defineReader("listServices", TAGS.services, async (): Promise<ServiceRow[]> =>
  (await readTable("services", {
    columns: SERVICE_COLUMNS,
    filters: [eq("published", true)],
    order: [{ column: "sort" }, { column: "slug" }],
  })) as unknown as ServiceRow[],
);

export const getService = defineReader("getService", TAGS.services, async (slug: string): Promise<ServiceRow | null> => {
  const [row] = await readTable("services", { columns: SERVICE_COLUMNS, filters: [eq("slug", slug), eq("published", true)], limit: 1 });
  return (row as unknown as ServiceRow | undefined) ?? null;
});
