#!/bin/sh
# نسخة احتياطية: بيانات التطبيق والحسابات والشعارات في ملف واحد لكل نسخة داخل /backups
#   backup.sh          نسخة واحدة الآن
#   backup.sh --loop   نسخة يومية عند الساعة BACKUP_HOUR (خدمة backup في docker-compose)
set -eu
once() {
  stamp=$(date +%Y-%m-%d_%H%M%S)
  while [ -e "/backups/ajyal-$stamp.backup" ]; do sleep 1; stamp=$(date +%Y-%m-%d_%H%M%S); done   # لا يُكتب فوق نسخة أبدًا
  tmp=/backups/.tmp-$stamp; mkdir -p "$tmp"
  # بيانات فقط (الهيكل تعيده ملفات migrations)، فتُستعاد في النسخة نفسها أو أحدث منها
  pg_dump -Fc --data-only -t 'public.*' -t auth.users -t auth.identities -t storage.buckets -t storage.objects \
          -t supabase_migrations.schema_migrations -f "$tmp/data.dump" 2>&1 \
    | grep -v -e 'circular foreign-key' -e '^pg_dump: detail' -e '^pg_dump: hint' >&2 || true
  [ -s "$tmp/data.dump" ] || { rm -rf "$tmp"; echo "✗ فشل تفريغ قاعدة البيانات" >&2; return 1; }
  [ -d /storage ] && tar -C /storage -czf "$tmp/files.tar.gz" . || true
  tar -C "$tmp" -cf "/backups/ajyal-$stamp.backup" . && rm -rf "$tmp"
  find /backups -name 'ajyal-*.backup' -mtime +"${BACKUP_KEEP_DAYS:-30}" -delete
  echo "✓ $(date '+%F %T') نسخة احتياطية: ajyal-$stamp.backup"
}
if [ "${1:-}" != "--loop" ]; then once; exit 0; fi
last=""
while true; do
  if [ "$(date +%H)" -eq "${BACKUP_HOUR:-22}" ] && [ "$last" != "$(date +%F)" ]; then
    once || echo "✗ $(date '+%F %T') فشل النسخ الاحتياطي"
    last=$(date +%F)
  fi
  sleep 600
done
