-- يضبط كلمات مرور أدوار الخدمات الداخلية بعد تهيئة قاعدة البيانات لأول مرة
-- (يُركَّب في /etc/postgresql.schema.sql فيُشغَّل بعد إعداد Supabase الداخلي)
\set pgpass `echo "$POSTGRES_PASSWORD"`
alter user postgres with password :'pgpass';
alter user authenticator with password :'pgpass';
alter user pgbouncer with password :'pgpass';
alter user supabase_auth_admin with password :'pgpass';
alter user supabase_storage_admin with password :'pgpass';
