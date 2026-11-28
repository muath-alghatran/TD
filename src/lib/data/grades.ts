import { GRADES, type GradeRow } from "@/data/grades";
import { defineReader } from "./define";
import { TAGS } from "./tags";

export type { GradeKey, GradeRow } from "@/data/grades";

export const listGrades = defineReader("listGrades", TAGS.content, (): GradeRow[] => [...GRADES].sort((a, b) => a.sort - b.sort));
