/**
 * مهايئ psql لعنقود Postgres حقيقي (scripts/db/pg-compat.sh): يطبّق بيانات الاختبار المحلية نفسها
 * (src/lib/db/local/fixtures.ts) على القاعدة التي يقف أمامها PostgREST، فتتطابق بياناتها مع PGlite.
 * لا يوجد سائق Postgres في التبعيات، فالتنفيذ أوامر psql (spawnSync) والمعاملات ($n) تُدمج حرفيات مقتبسة.
 * للاختبار وحده: القيم هنا نصوص ثابتة من الكود لا مدخلات مستخدم.
 */
import { spawnSync } from "node:child_process";
import type { Actor } from "../exec/types";
import { LOCAL_AUTH_SQL, type LocalQuery } from "../local/instance";
import { applyLocalFixtures, type FixtureDb } from "../local/fixtures";
import { claimsFor } from "../sql/harness";

export function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

export function bindParams(sql: string, params: readonly unknown[] = []): string {
  return sql.replace(/\$(\d+)/g, (_, n: string) => {
    const index = Number(n) - 1;
    if (index >= params.length) throw new Error(`المعامل $${n} بلا قيمة`);
    return sqlLiteral(params[index]);
  });
}

export class PsqlDb {
  constructor(
    private readonly psql: string,
    private readonly url: string,
  ) {}

  /** ينفّذ نصاً بصلاحية مالك القاعدة ويرجع الخرج، ويرمي عند أول خطأ */
  run(sql: string): string {
    const res = spawnSync(this.psql, ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-d", this.url], { input: sql, encoding: "utf8" });
    if (res.status !== 0) throw new Error(`psql فشل: ${res.stderr || res.error?.message || res.status}`);
    return res.stdout;
  }

  /** قيمة واحدة (أول عمود من أول صف) */
  scalar(sql: string): string {
    return this.run(sql).trim().split("\n")[0] ?? "";
  }

  asFixtureDb(): FixtureDb {
    return {
      query: async <R,>(sql: string, params?: unknown[]) => {
        this.run(bindParams(sql, params));
        return [] as R[];
      },
      exec: async (sql) => {
        this.run(sql);
      },
      // الأوامر تُجمع ثم تُنفّذ في معاملة واحدة بدور المنفّذ ومطالباته (النتائج لا تُقرأ في بيانات الاختبار)
      as: async <T,>(actor: Actor, fn: (q: LocalQuery) => Promise<T>): Promise<T> => {
        const statements: string[] = [];
        const collect: LocalQuery = async <R,>(sql: string, params?: unknown[]) => {
          statements.push(`${bindParams(sql, params)};`);
          return [] as R[];
        };
        const out = await fn(collect);
        const claims = claimsFor(actor);
        this.run(
          `begin;\nset local role ${actor.role};\nselect set_config('request.jwt.claims', ${sqlLiteral(JSON.stringify(claims))}, true);\n${statements.join("\n")}\ncommit;`,
        );
        return out;
      },
    };
  }

  /** مخطط الدخول المحلي (جدولا auth.passwords وauth.mfa_factors) ثم بيانات الاختبار المحلية */
  async applyFixtures(): Promise<void> {
    if (this.scalar("select to_regclass('auth.passwords') is not null") === "t") return;
    this.run(LOCAL_AUTH_SQL);
    await applyLocalFixtures(this.asFixtureDb());
  }
}
