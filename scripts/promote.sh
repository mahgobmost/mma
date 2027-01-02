#!/usr/bin/env bash
# ترقية SHA من فرع لـmain: البوابات الأول، والدفع بعدها بس.
#
# ليه: كل تجربة كانت بتحصل على نفس قاعدة الإنتاج، فأي تجربة غلط بقت تلمس بيانات تاجر حقيقي.
# السكربت ده مابيكتبش في أي قاعدة أصلاً: بياخد SHA، بيجيب نسخة نضيفة منه في مجلد مؤقت،
# بيشغّل عليه نفس بوابات `npm run check` (tsc + الحراس + التيستات)، ولو أي حاجة حمرا بيقف.
# مفيش دفع ومفيش نشر جوه السكربت: بيطبع الأوامر اللي بعدها واللي لازم يتقاس على الحي.
#
# الاستخدام:
#   scripts/promote.sh <sha> [--dry-run] [--ci]
#
# الخروج: 0 = البوابات خضرا (أو الأنواع مؤجلة لـCI لبيئة ناقصة) · 1 = حاجة حمرا (مفيش ترقية) · 2 = استخدام غلط.
#
# «الكود غلط» و«البيئة ناقصة» حاجتين مختلفين. لو `next` مش متثبت بأنواعه (مفيش `.d.ts`)،
# `tsc` بيفشل بمئات TS7016 على كود سليم — وده كان هيوقف كل ترقية على أي جهاز مش فيه npm ci كامل.
# فمحليًا: البوابات التانية بتشتغل، وفحص الأنواع بيتأجل لـCI بعلامة واضحة. في `--ci` مفيش تأجيل:
# البوابات كلها بتحكم زي ما هي.
set -euo pipefail

usage() {
  echo "الاستخدام: scripts/promote.sh <sha> [--dry-run]" >&2
  echo "  <sha>        رقم الـcommit اللي عايز ترقّيه (٤٠ حرف hex)" >&2
  echo "  --dry-run    اطبع الخطة بس، من غير ما تشغّل البوابات" >&2
}

SHA=""
DRY="0"
CI="0"
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY="1" ;;
    --ci) CI="1" ;;
    -h|--help) usage; exit 0 ;;
    -*) echo "خيار مش معروف: $arg" >&2; usage; exit 2 ;;
    *) if [ -n "$SHA" ]; then echo "أكتر من SHA: $SHA و $arg" >&2; usage; exit 2; fi; SHA="$arg" ;;
  esac
done

if [ -z "$SHA" ]; then usage; exit 2; fi
if ! printf '%s' "$SHA" | grep -Eq '^[0-9a-f]{40}$'; then
  echo "الرقم مش SHA كامل (٤٠ حرف hex): $SHA" >&2
  exit 2
fi

cd "$(git rev-parse --show-toplevel)"

echo "== الترقية: $SHA"
echo "   الفرع الحالي: $(git rev-parse --abbrev-ref HEAD)"

# الـSHA لازم يكون على origin/main: الترقية بتمشي من الفرع لـmain، مش من كوميت مش مدفوع.
if ! git fetch -q origin main; then
  echo "مش قادر أجيب origin/main — وقفت. الترقية بتحتاج آخر main." >&2
  exit 1
fi
if ! git cat-file -e "$SHA^{commit}" 2>/dev/null; then
  echo "الكوميت $SHA مش موجود في النسخة دي — اعمل fetch الأول." >&2
  exit 1
fi
if ! git merge-base --is-ancestor "$SHA" origin/main; then
  echo "الكوميت $SHA مش على origin/main — الترقية بتدفع من فرع موجود على main." >&2
  echo "الطريق: branch → QA → البوابات → main → production. ادفع الفرع الأول." >&2
  exit 1
fi

if [ "$DRY" = "1" ]; then
  echo "== خطة (dry run)"
  echo "  1. نسخة نضيفة من $SHA في مجلد مؤقت"
  echo "  2. npm ci (لو node_modules مش موجود)"
  echo "  3. npm run check: tsc --noEmit + 6 حراس + vitest"
  echo "  4. لو خضرا: الباتش جاهز للدفع والنشر، وبعده القياس على الحي"
  exit 0
fi

WORKTREE="$(mktemp -d -t promote-XXXXXX)"
cleanup() { git worktree remove --force "$WORKTREE" >/dev/null 2>&1 || rm -rf "$WORKTREE"; }
trap cleanup EXIT

echo "== نسخة نضيفة في $WORKTREE"
git worktree add --detach "$WORKTREE" "$SHA" >/dev/null

# الباكدجات: نفس اللي في الشغل الحالي لو موجودة، وإلا تنزيل كامل. البوابات بتقرا بس.
if [ -d node_modules ]; then
  ln -s "$(pwd)/node_modules" "$WORKTREE/node_modules"
else
  echo "== node_modules مش موجود — npm ci"
  ( cd "$WORKTREE" && npm ci )
fi

LOG="$WORKTREE/.promote-check.log"

# هل `next` متثبت بأنواعه؟ صفر ملفات `.d.ts` = بيئة ناقصة، مش كود غلط.
TYPINGS=0
if [ -d "$WORKTREE/node_modules/next" ]; then
  TYPINGS=$(find "$WORKTREE/node_modules/next" -name '*.d.ts' 2>/dev/null | wc -l | tr -d ' ')
fi
ENV_INCOMPLETE="0"
if [ "$TYPINGS" = "0" ] && [ "$CI" = "0" ]; then ENV_INCOMPLETE="1"; fi

# البوابات اللي مابتحتاجش تعريفات باكدجات: نفس ترتيب `check` من غير tsc.
OTHER_GATES='node scripts/jsx-comment-check.mjs && node scripts/arabic-digits-check.mjs --strict && node scripts/english-check.mjs --strict && node scripts/rollback-guard.mjs && node scripts/silent-write-check.mjs && node scripts/no-silent-action-check.mjs && npx vitest run'

if [ "$ENV_INCOMPLETE" = "1" ]; then
  echo "== البيئة ناقصة: باكدج next من غير تعريفات ($TYPINGS ملف .d.ts) — فحص الأنواع مؤجل لـCI."
  echo "== البوابات الباقية بتشتغل دلوقتي."
  if ( cd "$WORKTREE" && eval "$OTHER_GATES" >"$LOG" 2>&1 ); then
    echo "== البوابات الباقية خضرا. فحص الأنواع هيتحقق في CI."
    echo "   مفيش تأكيد نهائي من الجهاز ده — الأخضر الرسمي هو CI."
    exit 0
  fi
  echo "== أحمر في بوابة مش الأنواع. مفيش ترقية." >&2
  tail -n 40 "$LOG" >&2
  exit 1
fi

echo "== البوابات: npm run check"
if ( cd "$WORKTREE" && npm run check >"$LOG" 2>&1 ); then
  echo "== خضرا. البوابات كلها عدّت على $SHA"
  echo ""
  echo "اللي بعده (بإيد اللي بيدفع، مش السكربت):"
  echo "  git push origin HEAD:main"
  echo "  npm run build && npx wrangler deploy"
  echo ""
  echo "وبعد النشر، القياس على الحي (قراية + تحقق نهائي بس):"
  echo "  - https://mma.mahgobmost.workers.dev/api/build  ← لازم يرجع $SHA"
  echo "  - الشاشات اللي اتغيّرت، بعينك، على متجر QA وعلى الحي بالقراية"
  exit 0
fi

echo "== أحمر. مفيش ترقية." >&2
tail -n 40 "$LOG" >&2
echo "" >&2
echo "اللوج الكامل: $LOG" >&2
exit 1
