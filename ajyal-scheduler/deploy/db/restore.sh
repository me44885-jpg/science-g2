#!/bin/sh
# يستعيد نسخة احتياطية (تُشغَّل داخل حاوية backup عبر restore.sh في مجلد deploy)
set -eu
file="$1"; tmp=$(mktemp -d)
tar -C "$tmp" -xf "$file"
[ -f "$tmp/data.dump" ] || { echo "✗ الملف ليس نسخة احتياطية صالحة"; exit 1; }
# تحقق أن النسخة ليست أحدث من التطبيق المثبّت
newest_backup=$(pg_restore -a -t schema_migrations -f - "$tmp/data.dump" | grep -Eo '^[0-9]{14}' | sort | tail -1)
newest_db=$(psql -tAc "select max(version) from supabase_migrations.schema_migrations")
if [ -n "$newest_backup" ] && [ "$newest_backup" \> "$newest_db" ]; then
  echo "✗ النسخة من إصدار أحدث من التطبيق المثبّت. حدّث التطبيق أولًا (update.sh)"; exit 1
fi
tables=$(psql -tAc "select string_agg(format('%I.%I', schemaname, tablename), ', ') from pg_tables where schemaname = 'public'")
psql -v ON_ERROR_STOP=1 -q -1 <<SQL
set client_min_messages = warning;
set session_replication_role = replica;
truncate $tables, auth.users, auth.identities, storage.objects, storage.buckets cascade;
SQL
# تُستعاد البيانات دون تشغيل المشغّلات (السجل وإنشاء الملفات الشخصية) لأنها محفوظة كما هي
PGOPTIONS='-c session_replication_role=replica' pg_restore --data-only --single-transaction --exit-on-error \
  -L /dev/stdin -d "$PGDATABASE" "$tmp/data.dump" <<LIST
$(pg_restore -l "$tmp/data.dump" | grep -v 'schema_migrations')
LIST
if [ -f "$tmp/files.tar.gz" ] && [ -d /storage ]; then
  find /storage -mindepth 1 -delete
  tar -C /storage -xzf "$tmp/files.tar.gz"
fi
rm -rf "$tmp"
echo "✓ تمت الاستعادة"
