#!/usr/bin/env bash
# تحديث التطبيق بعد استلام نسخة جديدة من الكود (git pull أو نسخ المجلد):
# نسخة احتياطية أولًا، ثم إعادة البناء، ثم تطبيق تحديثات قاعدة البيانات تلقائيًا.
set -euo pipefail
cd "$(dirname "$0")"
[ -s extra-ca.crt ] && export COMPOSE_FILE=docker-compose.yml:docker-compose.ca.yml
docker compose exec -T backup sh /scripts/backup.sh || echo "! تعذرت النسخة الاحتياطية (هل الخدمات متوقفة؟)"
docker compose build
docker compose up -d
docker compose logs --no-log-prefix migrate | tail -5
echo "✓ تم التحديث"
