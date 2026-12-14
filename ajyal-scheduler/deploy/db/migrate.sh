#!/bin/sh
# يطبّق ملفات supabase/migrations التي لم تُطبَّق بعد، بالترتيب، ويسجّلها. آمن للتكرار.
set -eu
echo "⏳ انتظار جاهزية قاعدة البيانات وخدمات الدخول والتخزين…"
i=0
until psql -tAc "select to_regclass('auth.users') is not null and to_regclass('storage.buckets') is not null" 2>/dev/null | grep -q t; do
  i=$((i+1)); [ "$i" -gt 120 ] && { echo "✗ انتهت مهلة الانتظار"; exit 1; }
  sleep 2
done
psql -v ON_ERROR_STOP=1 -q <<'SQL'
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
SQL
applied=0
for f in /migrations/*.sql; do
  base=$(basename "$f" .sql); version=${base%%_*}; name=${base#*_}
  if [ "$(psql -tAc "select 1 from supabase_migrations.schema_migrations where version = '$version'")" = "1" ]; then continue; fi
  echo "→ $base"
  psql -v ON_ERROR_STOP=1 -q -1 -f "$f"
  psql -v ON_ERROR_STOP=1 -q -c "insert into supabase_migrations.schema_migrations (version, name) values ('$version', '$name')"
  applied=$((applied+1))
done
echo "✓ قاعدة البيانات محدّثة (طُبّق $applied ملف)"
