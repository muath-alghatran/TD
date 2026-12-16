import "server-only";
import type { GradeRow } from "@/data/grades";
import { readTable } from "@/lib/db/content";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { GradeKey, GradeRow } from "@/data/grades";

export const listGrades = defineReader("listGrades", TAGS.content, async (): Promise<GradeRow[]> =>
  (await readTable("grades", { columns: ["key", "name", "sort"], order: [{ column: "sort" }, { column: "key" }] })) as unknown as GradeRow[],
);
