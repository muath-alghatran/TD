#!/usr/bin/env bash
# اختبار التوافق مع Postgres وPostgREST حقيقيين (بدل PGlite): يقيم عنقوداً مؤقتاً بوضع Supabase strict
# (بلا منح افتراضي)، ويطبق كل الترحيلات والبذرة، ويشغّل PostgREST عليه، ثم يشغّل
# src/lib/db/compat بعملاء supabase-js حقيقيين، وينظف ما بدأه فقط.
#
# المتطلبات: Postgres (PG_BIN، الافتراضي 17 ثم 16 ثم 15 من /usr/lib/postgresql)، وcurl وtar وpython3.
# متغيرات اختيارية: PGRST_VERSION (12.2.12)، PGRST_BIN (مسار ملف postgrest جاهز)، PG_BIN.
# بيانات الاختبار المحلية (fixtures) يطبقها الاختبار نفسه بـpsql (src/lib/db/compat/psql-db.ts).
# ما بعد السكربت يمرَّر إلى vitest (مثل -t "اسم").
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PGRST_VERSION="${PGRST_VERSION:-12.2.12}"
PG_BIN="${PG_BIN:-}"
if [ -z "$PG_BIN" ]; then
  for v in 17 16 15; do
    if [ -x "/usr/lib/postgresql/$v/bin/initdb" ]; then PG_BIN="/usr/lib/postgresql/$v/bin"; break; fi
  done
fi
[ -x "$PG_BIN/initdb" ] || { echo "Postgres غير مثبت (PG_BIN)" >&2; exit 1; }

WORK="$(mktemp -d /tmp/pgcompat.XXXXXX)"
PGRST_PID=""
PG_STARTED=0
# initdb يرفض الجذر: نستعمل مستخدم النظام postgres عبر runuser حين نكون جذراً
RUN=()
if [ "$(id -u)" = "0" ]; then
  RUN=(runuser -u postgres --)
  chmod 755 "$WORK"
  chown postgres "$WORK"
fi

cleanup() {
  status=$?
  [ -n "$PGRST_PID" ] && kill "$PGRST_PID" 2>/dev/null || true
  if [ "$PG_STARTED" = "1" ]; then "${RUN[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; fi
  find "$WORK" -mindepth 1 -delete 2>/dev/null || true
  rmdir "$WORK" 2>/dev/null || true
  exit "$status"
}
trap cleanup EXIT

free_port() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])'; }
PG_PORT="$(free_port)"
PGRST_PORT="$(free_port)"
JWT_SECRET="compat-test-secret-compat-test-secret-0123456789"

# ملف PostgREST
if [ -n "${PGRST_BIN:-}" ]; then
  POSTGREST="$PGRST_BIN"
else
  mkdir -p "$WORK/pgrst"
  curl -fsSL -o "$WORK/pgrst/pgrst.tar.xz" "https://github.com/PostgREST/postgrest/releases/download/v$PGRST_VERSION/postgrest-v$PGRST_VERSION-linux-static-x86-64.tar.xz"
  tar -xf "$WORK/pgrst/pgrst.tar.xz" -C "$WORK/pgrst"
  POSTGREST="$WORK/pgrst/postgrest"
fi

# العنقود: trust على localhost
"${RUN[@]}" "$PG_BIN/initdb" -D "$WORK/data" -A trust -U postgres --encoding=UTF8 --locale=C.UTF-8 >"$WORK/initdb.log" 2>&1
"${RUN[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -o "-p $PG_PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=$WORK" -l "$WORK/pg.log" -w start >/dev/null
PG_STARTED=1
PSQL=("$PG_BIN/psql" -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "$PG_PORT" -U postgres)
"${PSQL[@]}" -d postgres -c "create database td"

# الإقلاع (strict + authenticator) ثم الترحيلات بترتيب أسمائها ثم البذرة
(cd "$ROOT" && npx tsx scripts/db/pg-compat-bootstrap.ts) >"$WORK/boot.sql"
"${PSQL[@]}" -d td -f "$WORK/boot.sql" >/dev/null 2>&1 || { echo "فشل الإقلاع" >&2; "${PSQL[@]}" -d td -f "$WORK/boot.sql" >&2; exit 1; }
for f in "$ROOT"/supabase/migrations/*.sql "$ROOT"/supabase/seed.sql; do
  "${PSQL[@]}" -d td -f "$f" >/dev/null 2>"$WORK/err.log" || { echo "فشل $(basename "$f"):" >&2; cat "$WORK/err.log" >&2; exit 1; }
done

cat >"$WORK/pgrst.conf" <<CONF
db-uri = "postgres://authenticator@127.0.0.1:$PG_PORT/td"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$JWT_SECRET"
db-max-rows = 1000
server-host = "127.0.0.1"
server-port = $PGRST_PORT
CONF
"$POSTGREST" "$WORK/pgrst.conf" >"$WORK/pgrst.log" 2>&1 &
PGRST_PID=$!
for _ in $(seq 1 50); do
  curl -fs -o /dev/null "http://127.0.0.1:$PGRST_PORT/" && break
  sleep 0.2
done
curl -fs -o /dev/null "http://127.0.0.1:$PGRST_PORT/" || { echo "PostgREST لم يقم:" >&2; cat "$WORK/pgrst.log" >&2; exit 1; }

cd "$ROOT"
PG_COMPAT_PSQL="$PG_BIN/psql" \
PG_COMPAT_URL="postgres://postgres@127.0.0.1:$PG_PORT/td" \
PGRST_URL="http://127.0.0.1:$PGRST_PORT" \
PGRST_JWT_SECRET="$JWT_SECRET" \
  npx vitest run src/lib/db/compat "$@"
