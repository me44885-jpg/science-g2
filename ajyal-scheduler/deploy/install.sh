#!/usr/bin/env bash
# تثبيت «جدول أجيال المواهب» على خادم المدرسة. يكفي Docker (مع Compose).
#   ./install.sh                 تثبيت عادي (يُطلب بريد المدير وكلمة مروره)
#   ./install.sh --demo          مع البيانات التجريبية والحسابات التجريبية (للتجربة فقط)
# متغيرات اختيارية: ADMIN_EMAIL ADMIN_PASSWORD SITE_URL APP_PORT
set -euo pipefail
cd "$(dirname "$0")"
DEMO=0; [ "${1:-}" = "--demo" ] && DEMO=1
# شبكة تفحص HTTPS؟ ضع شهادتها في deploy/extra-ca.crt فتُستخدم أثناء البناء فقط
[ -s extra-ca.crt ] && export COMPOSE_FILE=docker-compose.yml:docker-compose.ca.yml
dc() { docker compose "$@"; }

command -v docker >/dev/null || { echo "✗ Docker غير مثبت. راجع docs/school-server.md"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "✗ Docker Compose غير متوفر"; exit 1; }

if [ ! -f .env ]; then
  port=${APP_PORT:-80}
  ip=$(hostname -I 2>/dev/null | awk '{print $1}'); ip=${ip:-localhost}
  site=${SITE_URL:-http://$ip$([ "$port" = 80 ] || echo ":$port")}
  echo "• إنشاء الأسرار (.env) للعنوان $site"
  docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/w -w /w node:22-alpine node scripts/gen-env.mjs .env "$site" "$port"
fi
mkdir -p backups

echo "• بناء التطبيق (أول مرة قد تستغرق دقائق)…"
dc build
echo "• تشغيل الخدمات…"
dc up -d
echo "• انتظار جاهزية التطبيق…"
for i in $(seq 1 90); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q web)" 2>/dev/null)" = healthy ] && break
  [ "$i" = 90 ] && { echo "✗ لم يعمل التطبيق. السجل:"; dc logs --tail 50 web migrate; exit 1; }
  sleep 2
done

users=$(dc exec -T db psql -U postgres -tAc "select count(*) from auth.users")
if [ "$DEMO" = 1 ]; then
  if [ "$(dc exec -T db psql -U postgres -tAc "select count(*) from public.academic_years")" = 0 ]; then
    echo "• تحميل البيانات التجريبية…"
    dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -q < ../supabase/seed.sql
  fi
  for u in "admin@ajyal.local Admin#2026 admin" "scheduler@ajyal.local Sched#2026 scheduler" "viewer@ajyal.local Viewer#2026 viewer"; do
    set -- $u; dc exec -T web node - "$1" "$2" "$3" < scripts/create-user.mjs || true
  done
elif [ "$users" = 0 ]; then
  echo "• إنشاء حساب مدير النظام"
  email=${ADMIN_EMAIL:-}; pass=${ADMIN_PASSWORD:-}
  [ -n "$email" ] || read -rp "  البريد الإلكتروني للمدير: " email
  [ -n "$pass" ] || { read -rsp "  كلمة المرور (8 أحرف على الأقل): " pass; echo; }
  dc exec -T web node - "$email" "$pass" admin "مدير النظام" < scripts/create-user.mjs
fi

site=$(grep '^SITE_URL=' .env | cut -d= -f2-)
echo
echo "✓ التطبيق يعمل: افتح $site من أي جهاز على شبكة المدرسة"
echo "  النسخ الاحتياطية اليومية في: $(pwd)/backups"
