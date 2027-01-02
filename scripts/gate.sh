#!/usr/bin/env bash
# البوابة المحلية: أمر واحد، وحكم واحد.
#
# ليه: الـCI على GitHub مابيمنعش دفع ولا نشر (مفيش job نشر ولا `needs:`)، فكل «بوابة خضرا» كانت
# إرشادية. البوابة دي هي اللي بتمنع: اللي بيدفع بيشغّلها، ومايدفعش غير لما تطلع PASS، وبيبعت
# المخرجات مع الـSHA.
#
# الاستخدام:
#   npm run gate            # البوابة كاملة
#   bash scripts/gate.sh --fast   # الحراس + semgrep بس (تجربة سريعة للبوابة نفسها)
#
# الخروج: 0 = PASS · 1 = FAIL · 2 = مفيش داعي (استخدام غلط)
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
# semgrep بيتثبت في ~/.local/bin على أجهزة كتير — والمخرجات الناقصة مش بوابة نضيفة.
export PATH="$HOME/.local/bin:$PATH"

FAST="0"
[ "${1:-}" = "--fast" ] && FAST="1"

FAILED=0
SKIPPED=0
RESULTS=()

run() {
  local name="$1"; shift
  local out
  if out="$("$@" 2>&1)"; then
    RESULTS+=("PASS  $name")
    printf 'PASS  %s\n' "$name"
  else
    RESULTS+=("FAIL  $name")
    printf 'FAIL  %s\n' "$name"
    printf '%s\n' "$out" | tail -n 12 | sed 's/^/      /'
    FAILED=1
  fi
}

skip() {
  RESULTS+=("SKIP  $1 — $2")
  printf 'SKIP  %s — %s\n' "$1" "$2"
  SKIPPED=$((SKIPPED + 1))
}

echo "== البوابة على $(git rev-parse HEAD)"
echo "   الفرع: $(git rev-parse --abbrev-ref HEAD)"
echo ""

if [ "$FAST" = "0" ]; then
  # ١) الأنواع. بيئة ناقصة (next من غير .d.ts) مش كود غلط: بنقولها SKIP مش FAIL.
  TYPINGS=$(find node_modules/next -name '*.d.ts' 2>/dev/null | wc -l | tr -d ' ')
  if [ "${TYPINGS:-0}" = "0" ]; then
    skip "Typecheck" "باكدج next من غير تعريفات — الفحص بيتحقق في CI"
  else
    run "Typecheck" node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
  fi
  # ٢) التيستات
  run "Tests" node node_modules/vitest/vitest.mjs run
fi

# ٣) الحراس
run "Guard: jsx-comment" node scripts/jsx-comment-check.mjs
run "Guard: arabic-digits" node scripts/arabic-digits-check.mjs --strict
run "Guard: english" node scripts/english-check.mjs --strict
run "Guard: rollback" node scripts/rollback-guard.mjs
run "Guard: silent-write" node scripts/silent-write-check.mjs
run "Guard: no-silent-action" node scripts/no-silent-action-check.mjs
run "Guard: function-rewrite" node scripts/function-rewrite-check.mjs
run "Guard: promotion path" node scripts/promotion-doc-check.mjs
run "Guard: restore drill" node scripts/restore-drill-check.mjs

# ٤) semgrep على القواعد المضبوطة (مش p/default). مفيش semgrep = SKIP بصوت عالي، مش نجاح صامت.
if command -v semgrep >/dev/null 2>&1; then
  run "Security: semgrep" semgrep --config=p/typescript --config=p/owasp-top-ten --error --quiet
elif [ -x "$HOME/.local/bin/semgrep" ]; then
  run "Security: semgrep" "$HOME/.local/bin/semgrep" --config=p/typescript --config=p/owasp-top-ten --error --quiet
else
  skip "Security: semgrep" "مش متثبت — ثبّته أو شغّل البوابة في CI"
fi

echo ""
if [ "$FAILED" = "1" ]; then
  echo "GATE: FAIL — ممنوع الدفع. صلّح الأحمر وشغّل تاني، وابعت المخرجات دي مع الـSHA."
  exit 1
fi
echo "GATE: PASS — البوابة عدّت على $(git rev-parse --short HEAD). ابعت المخرجات دي مع الـSHA."
[ "$SKIPPED" = "0" ] || echo "($SKIPPED مرحلة SKIP — مش أخضر، ومش أحمر: اتقالت بسببها.)"
exit 0
