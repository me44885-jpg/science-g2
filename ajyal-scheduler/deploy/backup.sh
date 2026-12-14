#!/usr/bin/env bash
# نسخة احتياطية فورية في مجلد backups (إضافة إلى النسخة اليومية التلقائية)
set -euo pipefail
cd "$(dirname "$0")"
docker compose exec -T backup sh /scripts/backup.sh
