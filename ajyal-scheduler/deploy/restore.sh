#!/usr/bin/env bash
# استعادة نسخة احتياطية:  ./restore.sh backups/ajyal-2027-01-15_220000.backup
# تحذير: تستبدل كل البيانات الحالية (الجداول والحسابات والشعارات) بمحتوى النسخة.
set -euo pipefail
cd "$(dirname "$0")"
f=${1:?حدّد ملف النسخة، مثل: ./restore.sh backups/ajyal-….backup}
[ -f "$f" ] || { echo "✗ الملف غير موجود: $f"; exit 1; }
case "$(cd "$(dirname "$f")" && pwd)" in "$(pwd)/backups") ;; *) echo "✗ ضع الملف داخل مجلد backups أولًا"; exit 1;; esac
if [ "${2:-}" != "--yes" ]; then
  read -rp "ستُستبدل كل البيانات الحالية بمحتوى $(basename "$f"). اكتب «نعم» للمتابعة: " ok
  [ "$ok" = "نعم" ] || { echo "أُلغيت الاستعادة"; exit 1; }
fi
echo "• نسخة احتياطية من الوضع الحالي قبل الاستعادة…"
docker compose exec -T backup sh /scripts/backup.sh
docker compose stop web
trap 'docker compose start web >/dev/null 2>&1' EXIT   # يعود التطبيق للعمل حتى لو فشلت الاستعادة
if docker compose exec -T backup sh /scripts/restore.sh "/backups/$(basename "$f")"; then
  echo "✓ اكتملت الاستعادة"
else
  echo "✗ فشلت الاستعادة؛ البيانات السابقة محفوظة في آخر نسخة احتياطية بمجلد backups"; exit 1
fi
