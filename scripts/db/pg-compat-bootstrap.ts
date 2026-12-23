/**
 * npx tsx scripts/db/pg-compat-bootstrap.ts — يطبع SQL إقلاع عنقود Postgres حقيقي لاختبار التوافق مع
 * PostgREST (scripts/db/pg-compat.sh): ما يوفره Supabase بوضع strict (بلا منح افتراضي، كما في المشاريع
 * الجديدة) ثم دور authenticator الذي يدخل به PostgREST ويبدّل إلى anon وauthenticated وservice_role
 * بحسب المطالبة role في JWT.
 */
import { bootstrapSql } from "../../src/lib/db/sql/harness";

export const AUTHENTICATOR_SQL = /* sql */ `
create role authenticator login noinherit;
grant anon, authenticated, service_role to authenticator;
`;

process.stdout.write(`${bootstrapSql("strict")}\n${AUTHENTICATOR_SQL}\n`);
