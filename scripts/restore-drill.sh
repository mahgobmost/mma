#!/usr/bin/env bash
# تدريب الاسترجاع — سيرفر مؤقت، دامب حقيقي، أرقام بتتقارن، وتدمير كامل بعدها.
#
# ليه: الاسترجاع اللي بيتجرّب مرة واحدة بإيد مش استرجاع. التدريب ده بيعمل قاعدة فاضية على السيرفر
# اللي بيشغّله، بيرجّع فيها الدامب، بيقيس الأرقام اللي في `docs/ops/restore.md`، وبيمسح كل حاجة —
# في كل مسار خروج، حتى لو اتقطع في النص. مفيش قاعدة خارجية، ومفيش سر، ومفيش لمس للإنتاج.
#
# الاستخدام:
#   scripts/restore-drill.sh --dump <backup.dump.gz|backup.dump> [--pg-bin DIR] [--port 55432] [--json]
#
# الخروج: 0 = الأرقام مطابقة · 1 = فرق في رقم (بيطبع الفرق) · 2 = استخدام غلط · 3 = بيئة ناقصة (مفيش PG 17).
#
# النسخة لازم تكون 17: دامب 17 على PG16 بيرفض بـ`unrecognized configuration parameter "transaction_timeout"`.
set -euo pipefail

# الأرقام المرجعية من `docs/ops/restore.md` (تجربة ٢ يناير ٢٠٢٧). الحارس بيفشل لو أي واحد اختلف.
EXPECT_PUBLIC_TABLES=102
EXPECT_AUTH_TABLES=27
EXPECT_AUTH_USERS=45
EXPECT_AUDIT_LOG=209598
EXPECT_LANDING_ORDERS=102682

usage() {
  echo "الاستخدام: scripts/restore-drill.sh --dump <file> [--pg-bin DIR] [--port 55432] [--json]" >&2
}

DUMP=""
PG_BIN="${PG_BIN:-}"
PORT="55432"
JSON="0"
while [ $# -gt 0 ]; do
  case "$1" in
    --dump) DUMP="${2:-}"; shift 2 ;;
    --pg-bin) PG_BIN="${2:-}"; shift 2 ;;
    --port) PORT="${2:-}"; shift 2 ;;
    --json) JSON="1"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "خيار مش معروف: $1" >&2; usage; exit 2 ;;
  esac
done
[ -n "$DUMP" ] || { usage; exit 2; }
[ -f "$DUMP" ] || { echo "الدامب مش موجود: $DUMP" >&2; exit 2; }

# ١) بيناريز PostgreSQL 17 — من المسار اللي اتقال، أو من PATH، ولو مش موجودة بنقول إيه المطلوب بالظبط.
find_pg() {
  local dir="$1"
  if [ -n "$dir" ] && [ -x "$dir/initdb" ] && [ -x "$dir/pg_ctl" ]; then echo "$dir"; return 0; fi
  if command -v initdb >/dev/null 2>&1 && command -v pg_ctl >/dev/null 2>&1; then
    echo "$(dirname "$(command -v initdb)")"; return 0
  fi
  return 1
}
PG="$(find_pg "$PG_BIN" || true)"
if [ -z "$PG" ]; then
  echo "بيئة ناقصة: مفيش بيناريز PostgreSQL 17. نزّلها أو قول مكانها بـ--pg-bin." >&2
  echo "  apt-get install -y postgresql-17   (أو أي توزيعة فيها initdb 17)" >&2
  echo "  PG16 مش هينفع: الدامب 17 بيرفض transaction_timeout." >&2
  exit 3
fi
MAJOR="$("$PG/initdb" --version | sed -E 's/.* ([0-9]+).*/\1/')"
if [ "$MAJOR" != "17" ]; then
  echo "بيئة ناقصة: اللي موجود PostgreSQL $MAJOR والدامب محتاج 17." >&2
  exit 3
fi

WORK="$(mktemp -d -t restore-drill-XXXXXX)"
DATA="$WORK/data"
LOG="$WORK/restore.log"
STARTED_AT="$(date +%s)"
STOPPED="0"

cleanup() {
  local code=$?
  if [ "$STOPPED" = "0" ]; then
    STOPPED="1"
    if [ -f "$DATA/postmaster.pid" ]; then "$PG/pg_ctl" -D "$DATA" -m immediate -w stop >/dev/null 2>&1 || true; fi
    rm -rf "$WORK"
  fi
  exit "$code"
}
trap cleanup EXIT INT TERM

# ٢) سيرفر مؤقت على منفذ جانبي، ومفيش أي وصول شبكي: socket في مجلد العمل.
"$PG/initdb" -D "$DATA" -U postgres --auth=trust --encoding=UTF8 >"$WORK/initdb.log" 2>&1
"$PG/pg_ctl" -D "$DATA" -o "-p $PORT -k $WORK -c listen_addresses=''" -w -l "$WORK/server.log" start >/dev/null 2>&1
PSQL=("$PG/psql" -h "$WORK" -p "$PORT" -U postgres -d postgres -q -v ON_ERROR_STOP=0)
"$PG/createdb" -h "$WORK" -p "$PORT" -U postgres drill

# ٣) الاسترجاع: الترتيب اللي في restore.md — pre-data, بيانات, post-data — بيتحقق من الدامب نفسه لو `pg_restore` متاح.
RESTORE_CMD="psql"
if [ -x "$PG/pg_restore" ]; then RESTORE_CMD="pg_restore"; fi
case "$DUMP" in
  *.gz) UNZIP="zcat" ;;
  *) UNZIP="cat" ;;
esac
if [ "$RESTORE_CMD" = "pg_restore" ]; then
  # الأرشيف المضغوط بـ-Fc: pg_restore بيعرف الترتيب لوحده، ومفيش trigger بيشتغل قبل البيانات.
  "$UNZIP" "$DUMP" > "$WORK/backup.dump"
  "$PG/pg_restore" -h "$WORK" -p "$PORT" -U postgres -d drill --no-owner --no-privileges "$WORK/backup.dump" >"$LOG" 2>&1 || true
else
  "$UNZIP" "$DUMP" | "$PSQL" -d drill >"$LOG" 2>&1 || true
fi

# ٤) القياس
measure() { "${PSQL[@]}" -At -c "$1" 2>/dev/null | head -1 | tr -d '[:space:]'; }
PUBLIC_TABLES="$(measure "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")"
AUTH_TABLES="$(measure "select count(*) from information_schema.tables where table_schema='auth' and table_type='BASE TABLE'")"
AUTH_USERS="$(measure "select count(*) from auth.users")"
AUDIT_LOG="$(measure "select count(*) from audit_log")"
LANDING_ORDERS="$(measure "select count(*) from landing_orders")"
TOLERATED="$(grep -c '^ERROR' "$LOG" 2>/dev/null || true)"
DURATION="$(( $(date +%s) - STARTED_AT ))"

# ٥) الحارس: أي رقم مختلف = تدريب فاشل، والفرق بيتطبع.
FAILED="0"
compare() {
  local name="$1" actual="$2" expected="$3"
  if [ "$actual" != "$expected" ]; then
    echo "فرق في $name: المتوقع $expected · اللي طلع $actual (فرق $(( actual - expected )))" >&2
    FAILED="1"
  fi
}
compare "جداول public" "$PUBLIC_TABLES" "$EXPECT_PUBLIC_TABLES"
compare "جداول auth" "$AUTH_TABLES" "$EXPECT_AUTH_TABLES"
compare "auth.users" "$AUTH_USERS" "$EXPECT_AUTH_USERS"
compare "audit_log" "$AUDIT_LOG" "$EXPECT_AUDIT_LOG"
compare "landing_orders" "$LANDING_ORDERS" "$EXPECT_LANDING_ORDERS"

# ٦) التقرير
if [ "$JSON" = "1" ]; then
  printf '{"ok":%s,"public_tables":%s,"auth_tables":%s,"auth_users":%s,"audit_log":%s,"landing_orders":%s,"seconds":%s,"tolerated_errors":%s,"pg_major":%s,"expected":{"public_tables":%s,"auth_tables":%s,"auth_users":%s,"audit_log":%s,"landing_orders":%s}}\n' \
    "$([ "$FAILED" = "0" ] && echo true || echo false)" "$PUBLIC_TABLES" "$AUTH_TABLES" "$AUTH_USERS" "$AUDIT_LOG" "$LANDING_ORDERS" "$DURATION" "${TOLERATED:-0}" "$MAJOR" \
    "$EXPECT_PUBLIC_TABLES" "$EXPECT_AUTH_TABLES" "$EXPECT_AUTH_USERS" "$EXPECT_AUDIT_LOG" "$EXPECT_LANDING_ORDERS"
else
  echo "جداول public: $PUBLIC_TABLES/$EXPECT_PUBLIC_TABLES · auth: $AUTH_TABLES/$EXPECT_AUTH_TABLES · مستخدمين: $AUTH_USERS/$EXPECT_AUTH_USERS"
  echo "audit_log: $AUDIT_LOG/$EXPECT_AUDIT_LOG · landing_orders: $LANDING_ORDERS/$EXPECT_LANDING_ORDERS"
  echo "الزمن: ${DURATION}ث · أخطاء متحمّلة: ${TOLERATED:-0} · PG $MAJOR"
fi

if [ "$FAILED" = "1" ]; then
  echo "التدريب فشل: رقم مش مطابق. مفيش استرجاع موثوق قبل ما الأرقام تتطابق." >&2
  exit 1
fi
echo "التدريب نجح: كل الأرقام مطابقة، والسيرفر اتقفل واتمسح." >&2
exit 0
